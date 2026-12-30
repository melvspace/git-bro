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
import { openRevisionDropMenu } from './git-menus'
import type { PushPlan } from './PushForm'
import type { WorkspaceAction } from './WorkspaceActionBar'

export function useBranchActions({
  repoPath,
  repo,
  busy,
  perform,
  onClearSelection,
  onResetCommitForm,
  onShowAction,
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
  onShowAction: () => void
  onEnsureDetailsVisible: () => void
  onStartCompare: (action: RevisionAction) => void
  onOpenWorktree: (wt: Worktree) => Promise<void>
}) {
  const [action, setAction] = useState<WorkspaceAction | null>(null)

  const showAction = useCallback(
    (next: WorkspaceAction) => {
      onShowAction()
      setAction(next)
    },
    [onShowAction],
  )

  const execute = useCallback(
    async (args: readonly string[], options?: { reset?: boolean; finishAction?: boolean }) => {
      await perform(async () => {
        const output = await api.executeGit(repoPath, args)

        if (options?.finishAction) setAction(null)
        if (options?.reset) onResetCommitForm()
        if (args[0] !== 'fetch' && args[0] !== 'tag') onClearSelection()

        const firstLine = output.trim().split('\n')[0]
        notify(firstLine || `Git ${args[0] ?? 'command'} completed`)
      })
    },
    [repoPath, perform, onResetCommitForm, onClearSelection],
  )

  const named = useCallback(
    (kind: 'branch' | 'tag', start?: string) => showAction({ kind, start }),
    [showAction],
  )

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

  const switchLocalBranch = useCallback(
    async (localRef: string) => {
      await perform(async () => {
        const owner = await api.switchOrLocate(repoPath, localRef)
        setAction(null)

        if (owner) {
          await navigateWorktree(owner)
          return
        }

        onClearSelection()
        notify(`Switched to ${localRef.replace(/^refs\/heads\//, '')}`)
      })
    },
    [repoPath, perform, navigateWorktree, onClearSelection],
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
        showAction({ kind: 'track', ref: refName, suggested })

        return
      }

      if (tracked.length === 1) {
        await switchLocalBranch(tracked[0]!)
      } else {
        showAction({ kind: 'choose', branches: tracked })
      }
    },
    [busy, repo, switchLocalBranch, showAction],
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
          showAction({ kind: 'worktree', owner })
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
          showAction({ kind: 'worktree', owner })
          return
        }
        notify(`${action.title} completed`)
      })
    },
    [repo, showAction, perform, onClearSelection, onEnsureDetailsVisible, onStartCompare],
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
        setAction(null)
        notify(`Pushed to ${plan.remote}/${plan.branch}`)
      })
    },
    [perform, repoPath],
  )

  return {
    action,
    showAction,
    closeAction: () => setAction(null),
    execute,
    named,
    navigateWorktree,
    switchLocalBranch,
    activateBranch,
    runAction,
    handleRevisionDrop,
    confirmPush,
  }
}
