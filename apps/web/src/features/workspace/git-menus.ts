import {
  commitRevision,
  findTrackingBranches,
  findWorktreeForRef,
  getRevisionActions,
  refRevision,
  type Commit,
  type RepositorySnapshot,
  type Revision,
  type RevisionAction,
} from '@git3/contracts'
import {
  Archive,
  ArchiveRestore,
  ArrowRightLeft,
  ArrowUpFromLine,
  ClipboardCopy,
  Copy,
  FileDiff,
  FolderGit2,
  GitBranchPlus,
  GitCommitHorizontal,
  History,
  Pencil,
  Tag,
  Trash2,
  Undo2,
} from 'lucide-react'
import { promptUser } from '../../state/dialog-store'
import { openContextMenu, type MenuActionItem } from '../../state/menu-store'
import { notify } from '../../state/toast-store'
import { THEME_COLORS } from '../../utils/colors'
import { copyText } from '../../utils/paths'
import {
  dropActionLabel,
  operationIcon,
  revisionColor,
  revisionIcon,
} from '../revisions/revision-visuals'

export interface GitMenuCallbacks {
  readonly execute: (args: readonly string[], options?: { confirm?: string }) => Promise<void>
  readonly runAction: (action: RevisionAction) => Promise<void>
  readonly named: (kind: 'branch' | 'tag', id?: string) => Promise<void>
  readonly openPush: (source: Revision, remote?: string) => void
  readonly showRefHistory: (ref: string) => void
  readonly activateBranch: (ref: string) => Promise<void>
  readonly viewStash: (stash: string) => Promise<void>
}

function copyWithNotice(text: string) {
  void copyText(text).then(() => notify('Copied to clipboard'))
}

function buildIntegrationActions(
  repo: RepositorySnapshot,
  source: Revision,
  callbacks: GitMenuCallbacks,
): MenuActionItem[] {
  const target =
    repo.currentRef && repo.refs[repo.currentRef] ? refRevision(repo, repo.currentRef) : null
  if (!target || target.id === source.id) return []

  const options = getRevisionActions(repo, source, target)
  const rebase = getRevisionActions(repo, target, source).find((a) => a.kind === 'rebase')
  const combined = [
    ...options.filter((a) => a.kind !== 'rebase' && a.kind !== 'push'),
    ...(rebase ? [rebase] : []),
  ]

  return combined.map((action, idx) => ({
    label:
      action.kind === 'merge'
        ? 'Merge into current branch…'
        : action.kind === 'squash'
          ? 'Squash into current branch…'
          : action.kind === 'rebase'
            ? 'Rebase current branch here…'
            : action.kind === 'compare'
              ? 'Compare with current branch'
              : action.kind === 'cherryPick'
                ? 'Cherry-pick commit…'
                : 'Push branch…',
    icon: operationIcon(action.kind),
    iconColor: action.kind === 'merge' ? THEME_COLORS.green : THEME_COLORS.muted,
    help: action.title,
    dividerBefore: idx === 0,
    onSelect: () => void callbacks.runAction(action),
  }))
}

export function openReferenceMenu(
  repo: RepositorySnapshot,
  refName: string,
  pos: { x: number; y: number },
  callbacks: GitMenuCallbacks,
) {
  if (!repo.refs[refName]) return
  const point = refRevision(repo, refName)
  const name = point.label
  const tracked = point.remote ? findTrackingBranches(repo, refName) : [refName]
  const owner = tracked.length === 1 ? findWorktreeForRef(repo, tracked[0]!) : undefined

  const actions: MenuActionItem[] = []

  if (!point.tag && !point.current && owner?.path !== repo.root) {
    actions.push({
      label: owner
        ? 'Open worktree'
        : tracked.length === 0
          ? 'Track remote branch…'
          : tracked.length > 1
            ? 'Choose tracking branch…'
            : 'Switch to branch',
      icon: owner ? FolderGit2 : ArrowRightLeft,
      onSelect: () => void callbacks.activateBranch(refName),
    })
  }

  if (point.tag) {
    actions.push({
      label: 'Check out detached',
      icon: GitCommitHorizontal,
      onSelect: () => void callbacks.execute(['switch', '--detach', refName]),
    })
  }

  actions.push(
    {
      label: 'Show history',
      icon: History,
      onSelect: () => callbacks.showRefHistory(refName),
    },
    {
      label: 'Copy name',
      icon: Copy,
      onSelect: () => copyWithNotice(name),
    },
    ...buildIntegrationActions(repo, point, callbacks),
    {
      label: 'Create branch here…',
      icon: GitBranchPlus,
      dividerBefore: true,
      onSelect: () => void callbacks.named('branch', refName),
    },
  )

  if (point.local) {
    if (repo.remotes.length > 0) {
      actions.push({
        label: 'Push branch…',
        icon: ArrowUpFromLine,
        iconColor: THEME_COLORS.blue,
        onSelect: () => callbacks.openPush(point),
      })
    }
    actions.push({
      label: 'Rename branch…',
      icon: Pencil,
      onSelect: () => {
        void (async () => {
          const next = await promptUser({ title: `Rename ${name}`, field: 'New name' })
          if (next) {
            await callbacks.execute(['branch', '-m', '--', name, next])
          }
        })()
      },
    })
  }

  if (point.local && !point.current && !owner) {
    actions.push({
      label: 'Delete branch…',
      help: 'Delete branch if fully merged (git branch -d)',
      icon: Trash2,
      destructive: true,
      dividerBefore: true,
      confirmLabel: 'Delete branch',
      onSelect: () => void callbacks.execute(['branch', '-d', '--', name]),
    })
  }

  if (point.tag) {
    actions.push({
      label: 'Delete local tag…',
      icon: Trash2,
      destructive: true,
      dividerBefore: true,
      confirmLabel: 'Delete tag',
      onSelect: () => void callbacks.execute(['tag', '-d', '--', name]),
    })
  }

  openContextMenu({
    x: pos.x,
    y: pos.y,
    width: 272,
    headers: [{ title: name, icon: revisionIcon(point), color: revisionColor(point) }],
    actions,
  })
}

export function openCommitMenu(
  repo: RepositorySnapshot,
  commit: Commit,
  pos: { x: number; y: number },
  callbacks: GitMenuCallbacks,
) {
  openContextMenu({
    x: pos.x,
    y: pos.y,
    width: 272,
    headers: [{ title: commit.subject, icon: GitCommitHorizontal, color: THEME_COLORS.blue }],
    actions: [
      { label: 'Copy commit hash', icon: Copy, onSelect: () => copyWithNotice(commit.id) },
      {
        label: 'Copy commit subject',
        icon: ClipboardCopy,
        onSelect: () => copyWithNotice(commit.subject),
      },
      ...buildIntegrationActions(repo, commitRevision(commit), callbacks),
      {
        label: 'Create branch here…',
        icon: GitBranchPlus,
        dividerBefore: true,
        onSelect: () => void callbacks.named('branch', commit.id),
      },
      {
        label: 'Tag commit…',
        icon: Tag,
        onSelect: () => void callbacks.named('tag', commit.id),
      },
    ],
  })
}

export function openStashMenu(
  repo: RepositorySnapshot,
  stash: string,
  pos: { x: number; y: number },
  callbacks: GitMenuCallbacks,
) {
  const title = repo.stashes[stash] ?? stash
  openContextMenu({
    x: pos.x,
    y: pos.y,
    headers: [{ title, icon: Archive }],
    actions: [
      {
        label: 'View changes',
        icon: FileDiff,
        onSelect: () => void callbacks.viewStash(stash),
      },
      {
        label: 'Apply stash',
        help: 'Apply these changes and keep the stash',
        icon: ArchiveRestore,
        onSelect: () => void callbacks.execute(['stash', 'apply', stash]),
      },
      {
        label: 'Pop stash…',
        help: 'Apply these changes and remove the stash on success',
        confirmLabel: 'Pop stash',
        icon: Undo2,
        onSelect: () => void callbacks.execute(['stash', 'pop', stash]),
      },
      {
        label: 'Drop stash…',
        icon: Trash2,
        destructive: true,
        dividerBefore: true,
        confirmLabel: 'Drop stash',
        onSelect: () => void callbacks.execute(['stash', 'drop', stash]),
      },
    ],
  })
}

export function openRevisionDropMenu(
  actions: readonly RevisionAction[],
  pos: { x: number; y: number },
  onSelect: (action: RevisionAction) => void,
) {
  const first = actions[0]
  if (!first) return

  openContextMenu({
    x: pos.x,
    y: pos.y,
    width: 316,
    headers: [
      {
        caption: 'Source',
        title: first.source.label,
        icon: revisionIcon(first.source),
        color: revisionColor(first.source),
      },
      {
        caption: 'Target',
        title: first.target.label,
        icon: revisionIcon(first.target),
        color: revisionColor(first.target),
      },
    ],
    actions: actions.map((action) => ({
      label: dropActionLabel(action),
      icon: operationIcon(action.kind),
      iconColor:
        action.kind === 'merge'
          ? THEME_COLORS.green
          : action.kind === 'push'
            ? THEME_COLORS.blue
            : THEME_COLORS.muted,
      help: [
        action.title,
        ...(action.switches ? [`Switch to ${action.checkout} first.`] : []),
        action.description,
      ].join('\n'),
      dividerBefore: action.kind === 'compare' && actions.length > 1,
      onSelect: () => onSelect(action),
    })),
  })
}
