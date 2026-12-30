import type { Worktree } from '@git3/contracts'
import { AlertTriangle, Check, Copy, FolderGit2, FolderOpen, Lock } from 'lucide-react'
import { openContextMenu } from '../../state/menu-store'
import { THEME_COLORS } from '../../utils/colors'
import { basename, copyWithNotice } from '../../utils/paths'

export function WorktreeRow({
  worktree,
  current,
  onOpen,
}: {
  worktree: Worktree
  current: boolean
  onOpen: () => void
}) {
  const Icon = worktree.prunable ? AlertTriangle : worktree.locked ? Lock : FolderGit2
  const iconColor = current
    ? THEME_COLORS.green
    : worktree.prunable
      ? THEME_COLORS.accent
      : THEME_COLORS.muted

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    openContextMenu({
      x: e.clientX,
      y: e.clientY,
      headers: [{ title: worktree.label, icon: FolderGit2 }],
      actions: [
        ...(!current
          ? [{ label: 'Open worktree', icon: FolderOpen, onSelect: onOpen }]
          : []),
        {
          label: 'Copy worktree path',
          icon: Copy,
          onSelect: () => {
            void copyWithNotice(worktree.path)
          },
        },
      ],
    })
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-current={current ? 'true' : undefined}
      title={`${worktree.label}\n${worktree.path}`}
      onClick={onOpen}
      onContextMenu={handleContextMenu}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen()
        }
      }}
      className={[
        'mx-1.5 flex h-full cursor-pointer items-center gap-2 rounded-[5px] py-1 pr-2 pl-3.5 transition-colors',
        current
          ? 'bg-green/10 text-green'
          : 'text-ink/90 hover:bg-hover/55',
      ].join(' ')}
    >
      <Icon size={13.5} className="shrink-0" style={{ color: iconColor }} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">{worktree.label}</span>
        <span className="block truncate text-[11px] text-muted">
          {basename(worktree.path)}
        </span>
      </span>
      {current && <Check size={13} className="shrink-0 text-green" />}
    </div>
  )
}
