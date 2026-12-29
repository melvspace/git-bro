import {
  findTrackingBranches,
  findWorktreeForRef,
  getRevisionActions,
  type Change,
  type ConflictSession,
  type RepositorySnapshot,
  type Resolution,
  type Revision,
  type RevisionAction,
  type Worktree,
} from '@git-bro/contracts'
import { useCallback, useState } from 'react'
import { api } from '../../api/client'
import { promptUser } from '../../state/dialog-store'
import { notify } from '../../state/toast-store'
import type { PushPlan } from '../dialogs/PushDialog'
import { openRevisionDropMenu } from './git-menus'

export interface DiffDialogState {
  readonly path: string
  readonly diff: string
  readonly change?: Change
}

export interface ConflictDialogState {
  readonly change: Change
  readonly session: ConflictSession
}

export interface PushDialogState {
  readonly source: Revision
  readonly remote?: string
}

export function useWorkspaceActions({
  repoPath,
  repo,
  busy,
  setBusy,
  refresh,
  onClearSelection,
  onResetCommitForm,
  onEnsureDetailsVisible,
  onOpenWorktree,
}: {
  repoPath: string
  repo: RepositorySnapshot | null
  busy: boolean
  setBusy: (b: boolean) => void
  refresh: () => void
  onClearSelection: () => void
  onResetCommitForm: () => void
  onEnsureDetailsVisible: () => void
  onOpenWorktree: (wt: Worktree) => Promise<void>
}) {
  const [diffDialog, setDiffDialog] = useState<DiffDialogState | null>(null)
  const [conflictDialog, setConflictDialog] = useState<ConflictDialogState | null>(null)
  const [pushDialog, setPushDialog] = useState<PushDialogState | null>(null)
  const [compareDialog, setCompareDialog] = useState<RevisionAction | null>(null)
  const [trackingBranches, setTrackingBranches] = useState<string[] | null>(null)

  const perform = useCallback(
    async (task: () => Promise<void>) => {
      if (busy) return
      setBusy(true)
      try {
        await task()
      } catch (err) {
        notify(err)
      } finally {
        setBusy(false)
        refresh()
      }
    },
    [busy, setBusy, refresh],
  )

  const execute = useCallback(
    async (args: readonly string[], options?: { confirm?: string; reset?: boolean }) => {
      if (options?.confirm) {
        const answer = await promptUser({
          title: options.confirm,
          description: `git ${args.join(' ')}`,
        })
        if (answer === null) return
      }

      await perform(async () => {
        const output = await api.executeGit(repoPath, args)
        if (options?.reset) onResetCommitForm()
        onClearSelection()
        const firstLine = output.trim().split('\n')[0]
        notify(firstLine || `Git ${args[0] ?? 'command'} completed`)
      })
    },
    [repoPath, perform, onResetCommitForm, onClearSelection],
  )

  const named = useCallback(
    async (kind: 'branch' | 'tag', id?: string) => {
      const name = await promptUser({
        title: `New ${kind}`,
        field: 'Name',
        confirm: 'Create',
      })
      if (!name) return
      await execute([
        ...(kind === 'branch' ? ['switch', '-c'] : ['tag', '--']),
        name,
        ...(id ? [id] : []),
      ])
    },
    [execute],
  )

  const stashChanges = useCallback(async () => {
    const text = await promptUser({
      title: 'Stash changes including untracked files',
      field: 'Description',
      confirm: 'Stash',
    })
    if (text) {
      await execute(['stash', 'push', '-u', '-m', text])
    }
  }, [execute])

  const navigateWorktree = useCallback(
    async (wt: Worktree) => {
      if (wt.path === repoPath) {
        onClearSelection()
        return
      }
      const exists = wt.prunable ? false : await api.pathExists(wt.path)
      if (!exists) {
        notify(`Worktree is unavailable at ${wt.path}`)
        return
      }
      await onOpenWorktree(wt)
    },
    [repoPath, onClearSelection, onOpenWorktree],
  )

  const offerWorktree = useCallback(
    async (owner: Worktree) => {
      const open = await promptUser({
        title: `Open the ${owner.label} worktree?`,
        description: `This branch is checked out at ${owner.path}. Open it to review and run the operation there.`,
        confirm: 'Open worktree',
      })
      if (open !== null) {
        await navigateWorktree(owner)
      }
    },
    [navigateWorktree],
  )

  const switchLocalBranch = useCallback(
    async (localRef: string) => {
      await perform(async () => {
        const owner = await api.switchOrLocate(repoPath, localRef)
        if (owner) {
          await navigateWorktree(owner)
          return
        }
        onClearSelection()
        onResetCommitForm()
        notify(`Switched to ${localRef.replace(/^refs\/heads\//, '')}`)
      })
    },
    [repoPath, perform, navigateWorktree, onClearSelection, onResetCommitForm],
  )

  const activateBranch = useCallback(
    async (refName: string) => {
      if (busy || !repo) return
      if (!refName.startsWith('refs/remotes/')) {
        await switchLocalBranch(refName)
        return
      }

      const tracked = findTrackingBranches(repo, refName)
      if (tracked.length === 0) {
        const remote = repo.remotes.find((name) => refName.startsWith(`refs/remotes/${name}/`))
        if (!remote) {
          notify('This remote is no longer configured.')
          return
        }
        const suggested = refName.slice(`refs/remotes/${remote}/`.length)
        const name = await promptUser({
          title: `Track ${remote}/${suggested}`,
          field: 'Local branch name',
          initialValue: suggested,
          confirm: 'Create and switch',
        })
        if (name) {
          await execute(['switch', '--track', '-c', name, refName])
        }
        return
      }

      if (tracked.length === 1) {
        await switchLocalBranch(tracked[0]!)
      } else {
        setTrackingBranches(tracked)
      }
    },
    [busy, repo, switchLocalBranch, execute],
  )

  const runAction = useCallback(
    async (action: RevisionAction) => {
      if (!repo) return
      if (action.kind === 'compare') {
        setCompareDialog(action)
        return
      }

      if (action.switches && action.checkout) {
        const owner = findWorktreeForRef(repo, `refs/heads/${action.checkout}`)
        if (owner) {
          await offerWorktree(owner)
          return
        }
      }

      const descriptionLines = [
        ...(action.switches ? [`This will check out ${action.checkout} first.`] : []),
        action.description,
        '',
        `git ${action.command.join(' ')}`,
      ]

      const confirmed = await promptUser({
        title: `${action.title}?`,
        description: descriptionLines.join('\n'),
        confirm: action.title.split(' ')[0] ?? 'Continue',
      })
      if (confirmed === null) return

      await perform(async () => {
        let owner: Worktree | null = null
        try {
          owner = await api.runRevisionAction({
            root: repo.root,
            sourceRef: action.source.ref,
            sourceId: action.source.id,
            sourceLabel: action.source.label,
            targetRef: action.target.ref,
            targetId: action.target.id,
            targetLabel: action.target.label,
            checkout: action.checkout,
            expectedBranch: repo.currentRef ? repo.branch : null,
            canIntegrate: repo.canIntegrate,
            command: action.command,
          })
        } finally {
          if (!owner) {
            onClearSelection()
            onEnsureDetailsVisible()
          }
        }

        if (owner) {
          await offerWorktree(owner)
          return
        }
        notify(`${action.title} completed`)
      })
    },
    [repo, offerWorktree, perform, onClearSelection, onEnsureDetailsVisible],
  )

  const handleRevisionDrop = useCallback(
    (source: Revision, target: Revision, pos: { x: number; y: number }) => {
      if (busy || !repo) return
      const actions = getRevisionActions(repo, source, target)
      if (actions.length === 0) return
      openRevisionDropMenu(actions, pos, (chosen) => void runAction(chosen))
    },
    [busy, repo, runAction],
  )

  const openDiff = useCallback(
    async (filePath: string, loadDiff: () => Promise<string>, change?: Change) => {
      try {
        const diff = await loadDiff()
        setDiffDialog({ path: filePath, diff, change })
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
        setConflictDialog({ change, session })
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
    },
    [repoPath, openConflict, perform],
  )

  const applyDiffSelection = useCallback(
    async (selectedLines: number[]) => {
      const current = diffDialog
      setDiffDialog(null)
      if (!current?.change) return
      if (selectedLines.length === 0) {
        await moveFiles([current.change])
      } else {
        await perform(async () => {
          await api.applyLines(repoPath, current.diff, selectedLines, current.change!)
        })
      }
    },
    [diffDialog, moveFiles, perform, repoPath],
  )

  const saveConflictChoices = useCallback(
    async (choices: Resolution[]) => {
      const current = conflictDialog
      setConflictDialog(null)
      if (!current) return
      await perform(async () => {
        await api.saveConflict({
          root: repoPath,
          change: current.change,
          choices,
          entries: current.session.entries,
          originalHash: current.session.originalHash,
        })
      })
    },
    [conflictDialog, perform, repoPath],
  )

  const confirmPush = useCallback(
    async (plan: PushPlan) => {
      setPushDialog(null)
      if (!plan.source.ref) return
      await perform(async () => {
        await api.pushBranch({
          root: repoPath,
          sourceRef: plan.source.ref!,
          sourceId: plan.source.id,
          remote: plan.remote,
          branch: plan.branch,
          track: plan.track,
        })
        notify(`Pushed to ${plan.remote}/${plan.branch}`)
      })
    },
    [perform, repoPath],
  )

  return {
    diffDialog,
    setDiffDialog,
    conflictDialog,
    setConflictDialog,
    pushDialog,
    setPushDialog,
    compareDialog,
    setCompareDialog,
    trackingBranches,
    setTrackingBranches,
    execute,
    named,
    stashChanges,
    navigateWorktree,
    switchLocalBranch,
    activateBranch,
    runAction,
    handleRevisionDrop,
    openDiff,
    openConflict,
    moveFiles,
    applyDiffSelection,
    saveConflictChoices,
    confirmPush,
  }
}
