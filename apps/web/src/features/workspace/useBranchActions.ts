import {
  findTrackingBranches,
  findWorktreeForRef,
  getRevisionActions,
  type RepositorySnapshot,
  type Revision,
  type RevisionAction,
  type Worktree,
} from '@git3/contracts'
import { useCallback, useState } from 'react'
import { api } from '../../api/client'
import { promptUser } from '../../state/dialog-store'
import { notify } from '../../state/toast-store'
import type { PushPlan } from '../dialogs/PushDialog'
import { openRevisionDropMenu } from './git-menus'

export interface PushDialogState {
  readonly source: Revision
  readonly remote?: string
}

export function useBranchActions({
  repoPath,
  repo,
  busy,
  perform,
  onClearSelection,
  onResetCommitForm,
  onEnsureDetailsVisible,
  onStartCompare,
  onOpenWorktree,
}: {
  repoPath: string
  repo: RepositorySnapshot | null
  busy: boolean
  perform: (task: () => Promise<void>) => Promise<void>
  onClearSelection: () => void
  onResetCommitForm: () => void
  onEnsureDetailsVisible: () => void
  onStartCompare: (action: RevisionAction) => void
  onOpenWorktree: (wt: Worktree) => Promise<void>
}) {
  const [pushDialog, setPushDialog] = useState<PushDialogState | null>(null)
  const [trackingBranches, setTrackingBranches] = useState<string[] | null>(null)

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
      const name = await promptUser({ title: `New ${kind}`, field: 'Name', confirm: 'Create' })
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
    if (text) await execute(['stash', 'push', '-u', '-m', text])
  }, [execute])

  const navigateWorktree = useCallback(
    async (wt: Worktree) => {
      if (wt.path === repoPath) {
        onClearSelection()

        return
      }

      try {
        if (wt.prunable || !(await api.pathExists(wt.path))) {
          notify(new Error(`Worktree is unavailable at ${wt.path}`))

          return
        }

        await onOpenWorktree(wt)
      } catch (error) {
        notify(error)
      }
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
      if (open !== null) await navigateWorktree(owner)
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
        if (name) await execute(['switch', '--track', '-c', name, refName])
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
        onStartCompare(action)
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
    [repo, offerWorktree, perform, onClearSelection, onEnsureDetailsVisible, onStartCompare],
  )

  const handleRevisionDrop = useCallback(
    (source: Revision, target: Revision, pos: { x: number; y: number }) => {
      if (busy || !repo) return
      const actions = getRevisionActions(repo, source, target)

      if (actions.length === 0) return

      if (actions.length === 1 && actions[0]?.kind === 'compare') {
        onStartCompare(actions[0])

        return
      }

      openRevisionDropMenu(actions, pos, (chosen) => void runAction(chosen))
    },
    [busy, repo, runAction, onStartCompare],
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
    pushDialog,
    setPushDialog,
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
    confirmPush,
  }
}
