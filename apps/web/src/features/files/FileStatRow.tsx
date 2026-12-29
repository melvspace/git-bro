import type { FileStat } from '@git-bro/contracts'
import { ClipboardCopy, Copy, FileDiff, FileText } from 'lucide-react'
import { openContextMenu, type MenuActionItem } from '../../state/menu-store'
import { notify } from '../../state/toast-store'
import { copyText, posixBasename } from '../../utils/paths'
import { FileLabel } from './FileLabel'

export function openFileContextMenu({
  x,
  y,
  path,
  onView,
  viewLabel = 'View changes',
  moveAction,
}: {
  x: number
  y: number
  path: string
  onView: () => void
  viewLabel?: string
  moveAction?: MenuActionItem
}) {
  openContextMenu({
    x,
    y,
    headers: [{ title: posixBasename(path), icon: FileText }],
    actions: [
      { label: viewLabel, icon: FileDiff, onSelect: onView },
      ...(moveAction ? [moveAction] : []),
      {
        label: 'Copy relative path',
        icon: Copy,
        dividerBefore: true,
        onSelect: () => {
          void copyText(path).then(() => notify('Copied to clipboard'))
        },
      },
      {
        label: 'Copy file name',
        icon: ClipboardCopy,
        onSelect: () => {
          void copyText(posixBasename(path)).then(() => notify('Copied to clipboard'))
        },
      },
    ],
  })
}

export function FileStatRow({
  file,
  onView,
}: {
  file: FileStat
  onView: () => void
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onView}
      onContextMenu={(e) => {
        e.preventDefault()
        openFileContextMenu({ x: e.clientX, y: e.clientY, path: file.path, onView })
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onView()
        }
      }}
      className="flex h-[34px] items-center gap-2 bg-panel px-3 hover:bg-hover/50 cursor-pointer transition-colors"
    >
      <FileText size={15} className="shrink-0 text-muted" />
      <div className="min-w-0 flex-1">
        <FileLabel path={file.path} />
      </div>
      {file.added === null ? (
        <span className="shrink-0 font-mono text-[12px] text-muted">Binary</span>
      ) : (
        <span className="flex shrink-0 items-center gap-1.5 font-mono text-[12px] tabular-nums">
          <span className="text-green">+{file.added}</span>
          <span className="text-accent">-{file.removed}</span>
        </span>
      )}
    </div>
  )
}
