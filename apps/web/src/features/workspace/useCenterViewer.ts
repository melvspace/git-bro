import type { Change, ConflictSession, Resolution, WorkingTree } from '@git3/contracts'
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { api } from '../../api/client'
import { confirmAction } from '../../state/dialog-store'

type FilePreview = {
  readonly path: string
  readonly change?: Change
}

type LoadedPreview =
  | (FilePreview & { readonly kind: 'diff'; readonly diff: string })
  | (FilePreview & {
      readonly kind: 'conflict'
      readonly change: Change
      readonly session: ConflictSession
    })
  | (FilePreview & { readonly kind: 'manual'; readonly change: Change })

export type CenterViewState =
  | LoadedPreview
  | (FilePreview & { readonly kind: 'loading' })
  | (FilePreview & {
      readonly kind: 'error'
      readonly message: string
      readonly retry: () => void
    })

interface ConflictDraft {
  readonly hash: string
  readonly entries: string
  readonly choices: (Resolution | null)[]
}

export function useCenterViewer({
  repoPath,
  tree,
  perform,
  onFinished,
}: {
  repoPath: string
  tree?: WorkingTree
  perform: (task: () => Promise<void>) => Promise<void>
  onFinished: () => void
}) {
  const [centerView, setCenterView] = useState<CenterViewState | null>(null)
  const generation = useRef(0)
  const drafts = useRef(new Map<string, ConflictDraft>())

  const closeCenterView = useCallback(() => {
    generation.current += 1
    setCenterView(null)
  }, [])

  useEffect(
    () => () => {
      generation.current += 1
    },
    [],
  )

  const openPreview = useCallback(async function load(
    file: FilePreview,
    read: () => Promise<LoadedPreview>,
    background = false,
  ) {
    const token = ++generation.current

    if (!background) setCenterView({ ...file, kind: 'loading' })

    try {
      const preview = await read()

      if (token === generation.current) setCenterView(preview)
    } catch (err) {
      if (token !== generation.current) return

      setCenterView({
        ...file,
        kind: 'error',
        message: err instanceof Error ? err.message : String(err),
        retry: () => void load(file, read),
      })
    }
  }, [])

  const openDiff = useCallback(
    (path: string, loadDiff: () => Promise<string>, change?: Change, background = false) =>
      openPreview(
        { path, change },
        async () => ({ kind: 'diff', path, change, diff: await loadDiff() }),
        background,
      ),
    [openPreview],
  )

  const openConflict = useCallback(
    (change: Change) =>
      openPreview({ path: change.path, change }, async () => {
        const session = await api.readConflict(repoPath, change)

        return session
          ? { kind: 'conflict', path: change.path, change, session }
          : { kind: 'manual', path: change.path, change }
      }),
    [repoPath, openPreview],
  )

  const finish = useCallback(() => {
    closeCenterView()
    onFinished()
  }, [closeCenterView, onFinished])

  const refreshWorkingView = useEffectEvent(async (snapshot: WorkingTree) => {
    const unresolved = new Set(
      snapshot.unstaged
        .filter((file) => file.status === 'U')
        .map((file) => file.path),
    )

    for (const path of drafts.current.keys()) {
      if (!unresolved.has(path)) drafts.current.delete(path)
    }

    if (centerView?.kind !== 'diff' || !centerView.change) return

    const files = centerView.change.staged ? snapshot.staged : snapshot.unstaged
    const change = files.find((file) => file.path === centerView.path)

    if (!change || change.status === 'U') {
      finish()

      return
    }

    await openDiff(
      change.path,
      () => api.workingDiff(repoPath, change),
      change,
      true,
    )
  })

  useEffect(() => {
    if (tree) void refreshWorkingView(tree)
  }, [tree])

  const moveFiles = useCallback(
    async (files: readonly Change[], onMoved?: () => void) => {
      const first = files[0]

      if (!first) return

      if (first.status === 'U' && centerView?.kind !== 'manual') {
        return openConflict(first)
      }

      if (files.length > 100) {
        const verb = first.staged ? 'Unstage' : 'Stage'
        const answer = await confirmAction({
          title: `${verb} ${files.length} files?`,
          description: repoPath,
          confirm: verb,
        })

        if (!answer) return
      }

      const token = generation.current

      await perform(async () => {
        await api.stageFiles(repoPath, files)

        if (
          token === generation.current &&
          centerView?.change &&
          files.some((file) => file.path === centerView.path)
        ) {
          if (onMoved) onMoved()
          else finish()
        }
      })
    },
    [repoPath, openConflict, perform, centerView, finish],
  )

  const applyDiffSelection = useCallback(
    async (selectedLines: number[]) => {
      if (centerView?.kind !== 'diff' || !centerView.change) return

      const { change, diff } = centerView

      if (!selectedLines.length) return moveFiles([change])

      const token = generation.current

      await perform(async () => {
        await api.applyLines(repoPath, diff, selectedLines, change)

        if (token !== generation.current) return

        const updated = await api.workingDiff(repoPath, change)

        if (token !== generation.current) return

        if (updated.trim()) {
          setCenterView({ ...centerView, diff: updated })
        } else {
          finish()
        }
      })
    },
    [centerView, moveFiles, perform, repoPath, finish],
  )

  const session = centerView?.kind === 'conflict' ? centerView.session : null
  const draft = session && drafts.current.get(session.path)
  const initialChoices =
    draft && draft.hash === session?.originalHash && draft.entries === session.entries
      ? draft.choices
      : undefined

  const rememberChoices = (choices: (Resolution | null)[]) => {
    if (!session) return

    drafts.current.set(session.path, {
      hash: session.originalHash,
      entries: session.entries,
      choices,
    })
  }

  const saveConflictChoices = async (choices: Resolution[]) => {
    if (centerView?.kind !== 'conflict') return

    const { change, session } = centerView
    const token = generation.current

    await perform(async () => {
      await api.saveConflict({
        root: repoPath,
        change,
        choices,
        entries: session.entries,
        originalHash: session.originalHash,
      })
      drafts.current.delete(change.path)

      if (token === generation.current) finish()
    })
  }

  return {
    centerView,
    closeCenterView,
    openDiff,
    openConflict,
    moveFiles,
    applyDiffSelection,
    initialChoices,
    rememberChoices,
    saveConflictChoices,
  }
}
