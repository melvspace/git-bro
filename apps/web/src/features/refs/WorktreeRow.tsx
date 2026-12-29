import type { Worktree } from '@git-bro/contracts'
import { AlertTriangle, Check, Copy, FolderGit2, FolderOpen, Lock } from 'lucide-react'
import { openContextMenu } from '../../state/menu-store'
import { notify } from '../../state/toast-store'
import { THEME_COLORS } from '../../utils/colors'
import { copyText } from '../../utils/paths'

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
            void copyText(worktree.path).then(() => notify('Copied to clipboard'))
          },
        },
      ],
    })
  }

  return (
    <div
      role="button"
      tabIndex={0}
      title={worktree.path}
      onClick={onOpen}
      onContextMenu={handleContextMenu}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen()
        }
      }}
      className={[
        'flex h-[44px] items-center gap-2 pl-5 pr-3 cursor-pointer transition-colors',
        current ? 'bg-raised' : 'bg-panel hover:bg-hover/60',
      ].join(' ')}
    >
      <Icon size={15} className="shrink-0" style={{ color: iconColor }} />
      <div className="min-w-0 flex-1">
        <div
          className="truncate text-[13px] leading-tight"
          style={{ color: current ? THEME_COLORS.green : THEME_COLORS.ink }}
        >
          {worktree.label}
        </div>
        <div className="truncate text-[10px] text-muted">{worktree.path}</div>
      </div>
      {current && <Check size={13} className="shrink-0 text-green" />}
    </div>
  )
}
