import {
  findWorktreeForRef,
  isFolderNode,
  isRemoteRootNode,
  isSectionNode,
  refRevision,
  type RefGroupId,
  type RefNode,
  type RepositorySnapshot,
  type Revision,
  type Worktree,
} from '@git3/contracts'
import {
  Archive,
  ArrowRightLeft,
  ChevronDown,
  ChevronRight,
  Cloud,
  Ellipsis,
  FolderClosed,
  FolderGit2,
  FolderOpen,
  GitBranch,
  GitCompareArrows,
  Tag,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { THEME_COLORS } from '../../utils/colors'
import { useDragStore } from '../revisions/drag-store'
import { RevisionHandle, type RevisionDropHandler } from '../revisions/RevisionHandle'

const GROUP_ICONS: Record<RefGroupId, LucideIcon> = {
  worktrees: FolderGit2,
  'refs/heads': GitBranch,
  'refs/remotes': Cloud,
  'refs/tags': Tag,
  stash: Archive,
}

const INDENT_STEP = 14

export function RefNodeRow({
  repo,
  node,
  firstSection,
  currentRef,
  expanded,
  filtering,
  onToggle,
  onRef,
  onBranch,
  onCompare,
  onWorktree,
  onMenu,
  onStash,
  onViewStash,
  onDrop,
  onPublish,
}: {
  repo: RepositorySnapshot
  node: RefNode
  firstSection?: boolean
  currentRef: string
  expanded: boolean
  filtering: boolean
  onToggle: (path: string) => void
  onRef: (ref: string) => void
  onBranch: (ref: string) => void
  onCompare: (ref: string) => void
  onWorktree: (wt: Worktree) => void
  onMenu: (ref: string, pos: { x: number; y: number }) => void
  onStash: (stash: string, pos: { x: number; y: number }) => void
  onViewStash: (stash: string) => void
  onDrop: RevisionDropHandler
  onPublish: (source: Revision, remote: string) => void
}) {
  const [publishHover, setPublishHover] = useState(false)
  const expandTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (expandTimer.current) clearTimeout(expandTimer.current)
    }
  }, [])

  const section = isSectionNode(node)
  const remoteRoot = isRemoteRootNode(node)
  const folder = isFolderNode(node)
  const active = node.path === currentRef
  const open = filtering || expanded
  const stash = node.group === 'stash' && !folder
  const branch = !folder && (node.group === 'refs/heads' || node.group === 'refs/remotes')
  const occupied = !active && branch ? findWorktreeForRef(repo, node.path) : undefined
  const canCompare =
    !folder &&
    !stash &&
    repo.currentRef &&
    repo.refs[repo.currentRef] &&
    repo.head !== repo.refs[node.path]
  const depthLevel = Math.max(0, node.depth - 1)
  const indentPx = section ? 8 : 10 + Math.min(5, depthLevel) * INDENT_STEP

  const tone = active
    ? THEME_COLORS.green
    : remoteRoot || (node.group === 'refs/remotes' && !folder)
      ? THEME_COLORS.blue
      : THEME_COLORS.muted

  const Icon =
    folder && !remoteRoot ? (open ? FolderOpen : FolderClosed) : GROUP_ICONS[node.group]

  const activate = () => {
    if (folder) {
      if (!filtering) onToggle(node.path)
    } else if (stash) {
      onViewStash(node.path)
    } else {
      onRef(node.path)
    }
  }

  const openItemMenu = (pos: { x: number; y: number }) => {
    if (stash) onStash(node.path, pos)
    else onMenu(node.path, pos)
  }

  const canPublishDrop = () => {
    if (!remoteRoot) return false
    const payload = useDragStore.getState().payload
    return (
      payload?.kind === 'revision' &&
      payload.repoRoot === repo.root &&
      payload.revision.local &&
      repo.remotes.includes(node.name)
    )
  }

  if (section) {
    return (
      <button
        type="button"
        aria-expanded={open}
        disabled={filtering}
        onClick={activate}
        className={[
          'group flex h-[28px] w-full cursor-pointer items-center gap-1.5 px-2.5 text-left transition-colors enabled:hover:bg-hover/30',
          firstSection ? '' : 'mt-2',
        ].join(' ')}
      >
        <span className="inline-flex w-3.5 shrink-0 items-center justify-center text-muted/80 group-hover:text-ink">
          {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </span>
        <span className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-[0.06em] text-muted group-hover:text-ink">
          {node.name}
        </span>
        <span className="rounded bg-raised px-1.5 py-[1px] font-mono text-[11px] text-muted tabular-nums">
          {node.count}
        </span>
      </button>
    )
  }

  const guideLines = Array.from({ length: Math.min(5, depthLevel) }, (_, level) => (
    <span
      key={level}
      aria-hidden="true"
      style={{ left: 16 + level * INDENT_STEP }}
      className="pointer-events-none absolute top-0 bottom-0 w-px bg-edge/70"
    />
  ))

  const row = (
    <div
      onContextMenu={(e) => {
        if (folder) return
        e.preventDefault()
        openItemMenu({ x: e.clientX, y: e.clientY })
      }}
      style={{ paddingLeft: indentPx }}
      className={[
        'group relative mx-1.5 flex h-[27px] items-center rounded-[5px] pr-1 transition-colors',
        active ? 'bg-green/10 text-green' : 'text-ink/90 hover:bg-hover/55',
        publishHover ? 'ring-2 ring-inset ring-accent bg-accent/10' : '',
      ].join(' ')}
    >
      {guideLines}

      <button
        type="button"
        aria-expanded={folder ? open : undefined}
        aria-current={active ? 'true' : undefined}
        disabled={folder && filtering}
        title={
          branch
            ? `${node.path}\nDouble-click to ${occupied ? 'open worktree' : 'switch branches'}`
            : stash
              ? node.name
              : node.path
        }
        onClick={activate}
        onDoubleClick={() => {
          if (branch) onBranch(node.path)
        }}
        className="flex h-full min-w-0 flex-1 items-center rounded-[4px] text-left outline-none focus-visible:ring-1 focus-visible:ring-accent cursor-pointer"
      >
        {folder ? (
          <span className="mr-1 inline-flex w-3.5 shrink-0 items-center justify-center text-muted/80">
            {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </span>
        ) : (
          <span className="mr-1 w-1.5 shrink-0" />
        )}

        <Icon size={13.5} className="mr-1.5 shrink-0" style={{ color: tone }} />

        <span
          className={[
            'min-w-0 flex-1 truncate text-[13px]',
            active
              ? 'font-semibold text-green'
              : folder
                ? 'font-medium text-silver'
                : 'text-ink',
          ].join(' ')}
        >
          {node.name}
        </span>
      </button>

      {canCompare && (
        <button
          type="button"
          title={`Compare ${node.name} with ${repo.branch}`}
          onClick={() => onCompare(node.path)}
          className="icon-button hidden size-6 group-hover:inline-flex group-focus-within:inline-flex"
        >
          <GitCompareArrows size={14} />
        </button>
      )}

      {branch && !occupied && !active && (
        <button
          type="button"
          title={`Switch to ${node.name}`}
          onClick={() => onBranch(node.path)}
          className="icon-button hidden size-6 text-blue group-hover:inline-flex group-focus-within:inline-flex"
        >
          <ArrowRightLeft size={14} />
        </button>
      )}

      {occupied && (
        <button
          type="button"
          title={`Open worktree\n${occupied.path}`}
          onClick={() => onWorktree(occupied)}
          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-blue outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-accent cursor-pointer"
        >
          <FolderGit2 size={13} />
        </button>
      )}

      {folder ? (
        <span className="pr-1.5 font-mono text-[11px] text-muted/75 tabular-nums">
          {node.count}
        </span>
      ) : (
        <button
          type="button"
          title="Ref actions"
          aria-haspopup="menu"
          aria-label={`Actions for ${node.name}`}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            openItemMenu({ x: rect.left, y: rect.bottom + 2 })
          }}
          className="icon-button size-6 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
        >
          <Ellipsis size={13} />
        </button>
      )}
    </div>
  )

  if (folder) {
    return (
      <div
        onDragOver={(e) => {
          const payload = useDragStore.getState().payload
          if (payload?.kind !== 'revision' || payload.repoRoot !== repo.root) return

          if (!open && !expandTimer.current) {
            expandTimer.current = setTimeout(() => {
              expandTimer.current = null
              activate()
            }, 420)
          }

          if (canPublishDrop()) {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'move'
            if (!publishHover) setPublishHover(true)
          }
        }}
        onDragLeave={() => {
          if (expandTimer.current) {
            clearTimeout(expandTimer.current)
            expandTimer.current = null
          }
          setPublishHover(false)
        }}
        onDrop={(e) => {
          if (expandTimer.current) {
            clearTimeout(expandTimer.current)
            expandTimer.current = null
          }
          setPublishHover(false)
          if (!canPublishDrop()) return
          e.preventDefault()
          e.stopPropagation()
          const payload = useDragStore.getState().payload
          useDragStore.getState().clear()
          if (payload?.kind === 'revision') {
            onPublish(payload.revision, node.name)
          }
        }}
      >
        {row}
      </div>
    )
  }

  if (stash || !repo.refs[node.path]) {
    return row
  }

  return (
    <RevisionHandle
      repoRoot={repo.root}
      revision={refRevision(repo, node.path)}
      onDrop={onDrop}
    >
      {row}
    </RevisionHandle>
  )
}
