import { ArrowLeftToLine, ArrowRightToLine, Copy, Folder, FolderGit2, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { openContextMenu } from '../../state/menu-store'
import { notify } from '../../state/toast-store'
import { THEME_COLORS } from '../../utils/colors'
import { basename, copyText } from '../../utils/paths'

const TAB_WIDTH = 168

export function RepositoryTabs({
  paths,
  labels,
  active,
  onSelect,
  onClose,
  onMove,
  onNewTab,
}: {
  paths: readonly string[]
  labels: Readonly<Record<string, string>>
  active: string | null
  onSelect: (path: string) => void
  onClose: (path: string) => void
  onMove: (from: number, to: number) => void
  onNewTab: () => void
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)

  useEffect(() => {
    if (!active || !scrollRef.current) return
    const index = paths.indexOf(active)
    if (index < 0) return
    const el = scrollRef.current
    const left = TAB_WIDTH * index
    const right = left + TAB_WIDTH - el.clientWidth
    if (left < el.scrollLeft) {
      el.scrollLeft = left
    } else if (right > el.scrollLeft) {
      el.scrollLeft = Math.max(0, right)
    }
  }, [active, paths])

  const openTabMenu = (tab: string, index: number, e: React.MouseEvent) => {
    e.preventDefault()
    openContextMenu({
      x: e.clientX,
      y: e.clientY,
      headers: [{ title: basename(tab), icon: FolderGit2 }],
      actions: [
        {
          label: 'Copy repository path',
          icon: Copy,
          onSelect: () => {
            void copyText(tab).then(() => notify('Copied to clipboard'))
          },
        },
        ...(index > 0
          ? [
              {
                label: 'Move tab to start',
                icon: ArrowLeftToLine,
                onSelect: () => onMove(index, 0),
              },
            ]
          : []),
        ...(index < paths.length - 1
          ? [
              {
                label: 'Move tab to end',
                icon: ArrowRightToLine,
                onSelect: () => onMove(index, paths.length - 1),
              },
            ]
          : []),
        {
          label: 'Close tab',
          icon: X,
          dividerBefore: true,
          onSelect: () => onClose(tab),
        },
      ],
    })
  }

  return (
    <div
      ref={scrollRef}
      onWheel={(e) => {
        if (e.deltaY !== 0 && scrollRef.current) {
          scrollRef.current.scrollLeft += e.deltaY
        }
      }}
      className="flex h-full min-w-0 flex-1 items-stretch overflow-x-auto overflow-y-hidden"
    >
      {paths.map((tab, index) => {
        const selected = tab === active
        const label = labels[tab]
        const Icon = label ? FolderGit2 : Folder
        const isDropTarget = overIndex === index && dragIndex !== null && dragIndex !== index

        return (
          <div
            key={tab}
            draggable
            onDragStart={(e) => {
              setDragIndex(index)
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('application/x-git3-tab', String(index))
            }}
            onDragOver={(e) => {
              if (dragIndex === null) return
              e.preventDefault()
              e.dataTransfer.dropEffect = 'move'
              setOverIndex(index)
            }}
            onDragLeave={() => {
              if (overIndex === index) setOverIndex(null)
            }}
            onDrop={(e) => {
              if (dragIndex === null) return
              e.preventDefault()
              onMove(dragIndex, index)
              setDragIndex(null)
              setOverIndex(null)
            }}
            onDragEnd={() => {
              setDragIndex(null)
              setOverIndex(null)
            }}
            onContextMenu={(e) => openTabMenu(tab, index, e)}
            style={{ width: TAB_WIDTH }}
            className={[
              'group flex h-full shrink-0 items-center border-r border-base border-t-2 transition-colors',
              selected ? 'border-t-accent bg-raised' : 'border-t-panel bg-panel hover:bg-raised/60',
              isDropTarget ? 'ring-1 ring-inset ring-accent' : '',
            ].join(' ')}
          >
            <button
              type="button"
              title={tab}
              onClick={() => onSelect(tab)}
              className="flex h-full min-w-0 flex-1 items-center gap-1.5 pl-3 pr-1 text-left cursor-pointer"
            >
              <Icon
                size={15}
                className="shrink-0"
                style={{ color: selected ? THEME_COLORS.accent : THEME_COLORS.muted }}
              />
              <span
                className={[
                  'truncate text-[13px]',
                  selected ? 'font-medium text-ink' : 'text-muted group-hover:text-ink',
                ].join(' ')}
              >
                {label ?? basename(tab)}
              </span>
            </button>
            <button
              type="button"
              title="Close tab"
              onClick={(e) => {
                e.stopPropagation()
                onClose(tab)
              }}
              className="mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted hover:bg-hover hover:text-ink cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )
      })}
      <button
        type="button"
        title="New tab (Home)"
        onClick={onNewTab}
        className="mx-1 inline-flex h-7 w-7 shrink-0 self-center items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink cursor-pointer"
      >
        <Plus size={16} />
      </button>
    </div>
  )
}
