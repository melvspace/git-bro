import {
  ArrowLeftToLine,
  ArrowRightToLine,
  Check,
  ChevronDown,
  Copy,
  Folder,
  FolderGit2,
  Plus,
  X,
} from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { openContextMenu } from '../../state/menu-store'
import { THEME_COLORS } from '../../utils/colors'
import { basename, copyWithNotice } from '../../utils/paths'

const MIN_TAB_WIDTH = 126
const IDEAL_TAB_WIDTH = 168
const CONTROL_WIDTH = 32

export function RepositoryTabs({
  paths,
  labels,
  active,
  onSelect,
  onClose,
  onMove,
  onNewTab,
  isMac,
}: {
  paths: readonly string[]
  labels: Readonly<Record<string, string>>
  active: string | null
  onSelect: (path: string) => void
  onClose: (path: string) => void
  onMove: (from: number, to: number) => void
  onNewTab: () => void
  isMac: boolean
}) {
  const navRef = useRef<HTMLElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)
  const [width, setWidth] = useState(0)

  const mod = isMac ? 'Cmd' : 'Ctrl'
  const available = Math.max(0, width - (active ? CONTROL_WIDTH : 0))
  const overflow = paths.length > 1 && available < paths.length * MIN_TAB_WIDTH
  const strip = Math.max(0, available - (overflow ? CONTROL_WIDTH : 0))
  const slots = Math.max(1, Math.floor(strip / MIN_TAB_WIDTH))
  const tabWidth = overflow
    ? strip / slots
    : Math.min(IDEAL_TAB_WIDTH, strip / Math.max(1, paths.length))

  useLayoutEffect(() => {
    const nav = navRef.current

    if (!nav) return

    const resize = () => setWidth(nav.clientWidth)
    const observer = new ResizeObserver(resize)
    observer.observe(nav)
    resize()

    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    const scroller = scrollRef.current

    if (!scroller || !active) return

    const selected = scroller.querySelector<HTMLElement>('[aria-current="page"]')
    selected?.parentElement?.scrollIntoView(
      { block: 'nearest', inline: 'nearest' },
    )
  }, [active, paths, tabWidth, slots])

  const showTabs = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()

    openContextMenu({
      x: rect.right - 300,
      y: rect.bottom + 5,
      width: 300,
      actions: paths.map((path) => ({
        label: labels[path] ?? basename(path),
        icon: path === active ? Check : FolderGit2,
        iconColor: path === active ? THEME_COLORS.green : undefined,
        help: path,
        onSelect: () => onSelect(path),
      })),
    })
  }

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
            void copyWithNotice(tab)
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
          shortcut: tab === active ? `${mod}+W` : undefined,
          icon: X,
          dividerBefore: true,
          onSelect: () => onClose(tab),
        },
      ],
    })
  }

  return (
    <nav
      ref={navRef}
      aria-label="Repositories"
      className="flex h-full min-w-0 flex-1 items-center"
    >
      <div
        ref={scrollRef}
        style={{ width: Math.min(strip, paths.length * tabWidth) }}
        onWheel={(e) => {
          if (!e.ctrlKey && e.deltaY !== 0) {
            e.currentTarget.scrollLeft += e.deltaY
          }
        }}
        className="flex h-full min-w-0 items-stretch overflow-x-auto overflow-y-hidden [scrollbar-width:none]"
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
              onContextMenu={(e) => {
                openTabMenu(
                  tab,
                  index,
                  e,
                )
              }}
              style={{ width: tabWidth }}
              className={[
                'group flex h-full max-w-full shrink-0 items-center border-r border-r-base border-t-2 transition-colors',
                selected
                  ? 'border-t-accent bg-raised'
                  : 'border-t-panel bg-panel hover:bg-raised/60',
                isDropTarget ? 'ring-1 ring-inset ring-accent' : '',
              ].join(' ')}
            >
              <button
                type="button"
                title={tab}
                aria-current={selected ? 'page' : undefined}
                onAuxClick={(e) => {
                  if (e.button === 1) onClose(tab)
                }}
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
                title={selected ? `Close tab (${mod}+W)` : 'Close tab'}
                aria-label={`Close ${label ?? basename(tab)}`}
                onClick={(e) => {
                  e.stopPropagation()
                  onClose(tab)
                }}
                className={[
                  'icon-button mr-1 size-6',
                  selected
                    ? ''
                    : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100',
                ].join(' ')}
              >
                <X size={14} />
              </button>
            </div>
          )
        })}
      </div>
      {overflow && (
        <button
          type="button"
          title="List open repositories"
          aria-haspopup="menu"
          onClick={showTabs}
          className="icon-button mx-0.5"
        >
          <ChevronDown size={16} />
        </button>
      )}
      {active && (
        <button
          type="button"
          title={`New tab (${mod}+T)`}
          onClick={onNewTab}
          className="icon-button mx-0.5"
        >
          <Plus size={16} />
        </button>
      )}
    </nav>
  )
}
