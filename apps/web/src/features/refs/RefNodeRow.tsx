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
} from '@git-bro/contracts'
import {
  Archive,
  ChevronDown,
  ChevronRight,
  Cloud,
  Ellipsis,
  FolderClosed,
  FolderGit2,
  FolderOpen,
  GitBranch,
  Tag,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { hexAlpha, THEME_COLORS } from '../../utils/colors'
import { useDragStore } from '../revisions/drag-store'
import { RevisionHandle, type RevisionDropHandler } from '../revisions/RevisionHandle'

const GROUP_ICONS: Record<RefGroupId, LucideIcon> = {
  worktrees: FolderGit2,
  'refs/heads': GitBranch,
  'refs/remotes': Cloud,
  'refs/tags': Tag,
  stash: Archive,
}

export function RefNodeRow({
  repo,
  node,
  currentRef,
  expanded,
  filtering,
  onToggle,
  onRef,
  onBranch,
  onWorktree,
  onMenu,
  onStash,
  onDrop,
  onPublish,
}: {
  repo: RepositorySnapshot
  node: RefNode
  currentRef: string
  expanded: boolean
  filtering: boolean
  onToggle: (path: string) => void
  onRef: (ref: string) => void
  onBranch: (ref: string) => void
  onWorktree: (wt: Worktree) => void
  onMenu: (ref: string, pos: { x: number; y: number }) => void
  onStash: (stash: string, pos: { x: number; y: number }) => void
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
  const indent = Math.min(76, Math.max(0, node.depth * 13))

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
    } else {
      onRef(node.path)
    }
  }

  const openItemMenu = (pos: { x: number; y: number }) => {
    if (stash) {
      onStash(node.path, pos)
    } else {
      onMenu(node.path, pos)
    }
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

  const row = (
    <div
      onClick={(e) => {
        if (stash) {
          openItemMenu({ x: e.clientX, y: e.clientY })
        } else {
          activate()
        }
      }}
      onDoubleClick={() => {
        if (branch) onBranch(node.path)
      }}
      onContextMenu={(e) => {
        if (folder) return
        e.preventDefault()
        openItemMenu({ x: e.clientX, y: e.clientY })
      }}
      style={{
        paddingLeft: 9 + indent,
        backgroundColor: active ? hexAlpha(THEME_COLORS.green, 0.08) : undefined,
      }}
      className={[
        'group flex h-[30px] items-center pr-1.5 cursor-pointer transition-colors',
        !active ? 'hover:bg-hover/50' : '',
        publishHover ? 'ring-2 ring-inset ring-accent bg-accent/10' : '',
      ].join(' ')}
    >
      {folder && (
        <span className="mr-1.5 inline-flex shrink-0 text-muted">
          {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </span>
      )}

      {!section && (
        <Icon size={14} className="mr-[7px] shrink-0" style={{ color: tone }} />
      )}

      <span
        title={stash ? node.name : node.path}
        className={[
          'min-w-0 flex-1 truncate',
          section
            ? 'text-[11px] font-bold uppercase tracking-[0.8px] text-muted'
            : active
              ? 'text-[13px] text-green'
              : 'text-[13px] text-ink',
        ].join(' ')}
      >
        {node.name}
      </span>

      {occupied && (
        <button
          type="button"
          title={`Open worktree\n${occupied.path}`}
          onClick={(e) => {
            e.stopPropagation()
            onWorktree(occupied)
          }}
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-blue hover:bg-hover cursor-pointer"
        >
          <FolderGit2 size={14} />
        </button>
      )}

      {folder ? (
        <span className="pr-1.5 font-mono text-[12px] text-muted tabular-nums">
          {node.count}
        </span>
      ) : (
        <button
          type="button"
          title="Ref actions"
          onClick={(e) => {
            e.stopPropagation()
            const rect = e.currentTarget.getBoundingClientRect()
            openItemMenu({ x: rect.left, y: rect.bottom + 2 })
          }}
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted opacity-60 hover:bg-hover hover:text-ink group-hover:opacity-100 cursor-pointer"
        >
          <Ellipsis size={14} />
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
    <RevisionHandle repoRoot={repo.root} revision={refRevision(repo, node.path)} onDrop={onDrop}>
      {row}
    </RevisionHandle>
  )
}
