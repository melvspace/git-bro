import type { Change, ConflictSession, Resolution } from '@git-bro/contracts'
import { useCallback, useState } from 'react'
import { api } from '../../api/client'
import { promptUser } from '../../state/dialog-store'
import { notify } from '../../state/toast-store'

export type CenterViewState =
  | { readonly kind: 'diff'; readonly path: string; readonly diff: string; readonly change?: Change }
  | { readonly kind: 'conflict'; readonly change: Change; readonly session: ConflictSession }

export function useCenterViewer({
  repoPath,
  perform,
}: {
  repoPath: string
  perform: (task: () => Promise<void>) => Promise<void>
}) {
  const [centerView, setCenterView] = useState<CenterViewState | null>(null)

  const closeCenterView = useCallback(() => {
    setCenterView(null)
  }, [])

  const openDiff = useCallback(
    async (filePath: string, loadDiff: () => Promise<string>, change?: Change) => {
      try {
        const diff = await loadDiff()
        setCenterView({ kind: 'diff', path: filePath, diff, change })
      } catch (err) {
        notify(err)
      }
    },
    [],
  )

  const openConflict = useCallback(
    async (change: Change) => {
      try {
        const session = await api.readConflict(repoPath, change)
        if (!session) {
          const answer = await promptUser({
            title: 'Stage the current resolution?',
            description: `No editable text conflict was found in ${change.path}. Check the file or deletion in your editor before staging.`,
            confirm: 'Stage resolution',
          })
          if (answer !== null) {
            await perform(async () => {
              await api.stageFiles(repoPath, [change])
            })
          }
          return
        }
        setCenterView({ kind: 'conflict', change, session })
      } catch (err) {
        notify(err)
      }
    },
    [repoPath, perform],
  )

  const moveFiles = useCallback(
    async (files: readonly Change[]) => {
      if (files.length === 0) return
      if (files[0]!.status === 'U') {
        await openConflict(files[0]!)
        return
      }
      const verb = files[0]!.staged ? 'Unstage' : 'Stage'
      if (files.length > 100) {
        const answer = await promptUser({
          title: `${verb} ${files.length} files?`,
          description: repoPath,
          confirm: verb,
        })
        if (answer === null) return
      }
      await perform(async () => {
        await api.stageFiles(repoPath, files)
      })
      setCenterView((prev) => {
        if (!prev?.change) return prev
        return files.some((f) => f.path === prev.change!.path && f.staged === prev.change!.staged)
          ? null
          : prev
      })
    },
    [repoPath, openConflict, perform],
  )

  const applyDiffSelection = useCallback(
    async (selectedLines: number[]) => {
      if (centerView?.kind !== 'diff' || !centerView.change) return
      const { change, diff } = centerView
      if (selectedLines.length === 0) {
        await moveFiles([change])
        return
      }
      await perform(async () => {
        await api.applyLines(repoPath, diff, selectedLines, change)
        const updatedDiff = await api.workingDiff(repoPath, change)
        if (updatedDiff.trim().length === 0) {
          setCenterView(null)
        } else {
          setCenterView({ kind: 'diff', path: change.path, diff: updatedDiff, change })
        }
      })
    },
    [centerView, moveFiles, perform, repoPath],
  )

  const saveConflictChoices = useCallback(
    async (choices: Resolution[]) => {
      if (centerView?.kind !== 'conflict') return
      const { change, session } = centerView
      setCenterView(null)
      await perform(async () => {
        await api.saveConflict({
          root: repoPath,
          change,
          choices,
          entries: session.entries,
          originalHash: session.originalHash,
        })
      })
    },
    [centerView, perform, repoPath],
  )

  return {
    centerView,
    closeCenterView,
    openDiff,
    openConflict,
    moveFiles,
    applyDiffSelection,
    saveConflictChoices,
  }
}
