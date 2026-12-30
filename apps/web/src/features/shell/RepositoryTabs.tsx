import {
  ArrowLeftToLine,
  ArrowRightToLine,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Folder,
  FolderGit2,
  Plus,
  X,
} from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useKeepVisible } from '../../components/ui/useKeepVisible'
import { openContextMenu, type MenuActionItem } from '../../state/menu-store'
import { groupTabs, useTabsStore } from '../../state/tabs-store'
import { THEME_COLORS } from '../../utils/colors'
import { basename, copyWithNotice } from '../../utils/paths'

const MIN_TAB_WIDTH = 126
const IDEAL_TAB_WIDTH = 168
const CONTROL_WIDTH = 32

export function RepositoryTabs({ isMac }: { isMac: boolean }) {
  const paths = useTabsStore((s) => s.paths)
  const links = useTabsStore((s) => s.links)
  const collapsed = useTabsStore((s) => s.collapsed)
  const active = useTabsStore((s) => s.active)
  const select = useTabsStore((s) => s.select)
  const close = useTabsStore((s) => s.close)
  const move = useTabsStore((s) => s.move)
  const toggleGroup = useTabsStore((s) => s.toggleGroup)
  const navRef = useRef<HTMLElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const dragged = useRef<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [width, setWidth] = useState(0)

  const groups = groupTabs({ paths, links })
  const tabs = Array.from(groups).flatMap(([root, members]) => {
    const representative = collapsed.get(root)
    const visible = representative ? [representative] : members

    return visible.map((path, index) => ({
      path,
      root,
      count: members.length,
      collapsed: Boolean(representative),
      first: index === 0,
      last: index === visible.length - 1,
    }))
  })

  const mod = isMac ? 'Cmd' : 'Ctrl'

  // Home also opens a new tab. Keep room for the label and overflow menu first.
  const showNewTab = active !== null && width >= MIN_TAB_WIDTH + CONTROL_WIDTH * 2
  const available = Math.max(0, width - (showNewTab ? CONTROL_WIDTH : 0))
  const overflow = tabs.length > 1 && available < tabs.length * MIN_TAB_WIDTH
  const strip = Math.max(0, available - (overflow ? CONTROL_WIDTH : 0))
  const slots = Math.max(1, Math.floor(strip / MIN_TAB_WIDTH))
  const tabWidth = overflow
    ? strip / slots
    : Math.min(IDEAL_TAB_WIDTH, strip / Math.max(1, tabs.length))

  useLayoutEffect(() => {
    const nav = navRef.current

    if (!nav) return

    const resize = () => setWidth(nav.clientWidth)
    const observer = new ResizeObserver(resize)
    observer.observe(nav)
    resize()

    return () => observer.disconnect()
  }, [])

  useKeepVisible(scrollRef, {
    index: tabs.findIndex((tab) => tab.path === active),
    itemSize: tabWidth,
    horizontal: true,
    revealKey: active ?? undefined,
  })

  const labelOf = (path: string) => links.get(path)?.label ?? basename(path)

  const showTabs = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()

    openContextMenu({
      x: rect.right - 300,
      y: rect.bottom + 5,
      width: 300,
      actions: paths.map((path) => ({
        label: labelOf(path),
        icon: path === active ? Check : FolderGit2,
        iconColor: path === active ? THEME_COLORS.green : undefined,
        help: path,
        onSelect: () => select(path),
      })),
    })
  }

  const openTabMenu = (tab: typeof tabs[number], e: React.MouseEvent) => {
    e.preventDefault()
    const { path, root, count } = tab
    const unit = count > 1 ? 'group' : 'tab'
    const actions: MenuActionItem[] = [
      {
        label: 'Copy repository path',
        icon: Copy,
        onSelect: () => void copyWithNotice(path),
      },
    ]

    if (path !== root) {
      actions.push({
        label: 'Open main worktree',
        icon: Folder,
        onSelect: () => select(root),
      })
    }

    if (count > 1) {
      actions.push({
        label: tab.collapsed ? 'Expand group' : 'Collapse group',
        icon: tab.collapsed ? ChevronRight : ChevronDown,
        onSelect: () => toggleGroup(root),
      })
    }

    if (root !== tabs[0]?.root) {
      actions.push({
        label: `Move ${unit} to start`,
        icon: ArrowLeftToLine,
        onSelect: () => move(paths.indexOf(path), 0),
      })
    }

    if (root !== tabs.at(-1)?.root) {
      actions.push({
        label: `Move ${unit} to end`,
        icon: ArrowRightToLine,
        onSelect: () => move(paths.indexOf(path), paths.length - 1),
      })
    }

    actions.push({
      label: 'Close tab',
      shortcut: path === active ? `${mod}+W` : undefined,
      icon: X,
      dividerBefore: true,
      onSelect: () => close(path),
    })

    openContextMenu({
      x: e.clientX,
      y: e.clientY,
      headers: [{ title: labelOf(path), icon: FolderGit2 }],
      actions,
    })
  }

  const endDrag = () => {
    dragged.current = null
    setOver(null)
  }

  return (
    <nav
      ref={navRef}
      aria-label="Repositories"
      className="flex h-full min-w-0 flex-1 items-center"
    >
      <div
        ref={scrollRef}
        style={{ width: Math.min(strip, tabs.length * tabWidth) }}
        onWheel={(e) => {
          if (!e.ctrlKey && e.deltaY !== 0) {
            e.currentTarget.scrollLeft += e.deltaY
          }
        }}
        className="flex h-full min-w-0 items-stretch overflow-x-auto overflow-y-hidden [overflow-anchor:none] [scrollbar-width:none]"
      >
        {tabs.map((tab) => {
          const { path, root, count, first, last } = tab
          const selected = path === active
          const linked = root !== path
          const label = labelOf(path)
          const Icon = linked ? FolderGit2 : Folder
          const Chevron = tab.collapsed ? ChevronRight : ChevronDown
          const verb = tab.collapsed ? 'Expand' : 'Collapse'
          const groupLabel = `${verb} ${basename(root)} group`

          return (
            <div
              key={path}
              draggable
              onDragStart={(e) => {
                dragged.current = path
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData(
                  'application/x-git3-tab',
                  String(paths.indexOf(path)),
                )
              }}
              onDragOver={(e) => {
                if (!dragged.current) return

                e.preventDefault()
                e.dataTransfer.dropEffect = 'move'
                setOver(dragged.current === path ? null : path)
              }}
              onDragLeave={() => {
                if (over === path) setOver(null)
              }}
              onDrop={(e) => {
                if (!dragged.current) return

                e.preventDefault()
                move(paths.indexOf(dragged.current), paths.indexOf(path))
                endDrag()
              }}
              onDragEnd={endDrag}
              onContextMenu={(e) => openTabMenu(tab, e)}
              style={{ width: tabWidth }}
              className={[
                'group relative flex h-full max-w-full shrink-0 items-stretch border-r-base transition-colors',
                selected
                  ? 'bg-raised hover:bg-hover/75 before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-accent'
                  : 'bg-panel hover:bg-hover',
                count > 1
                  ? 'after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-blue/45'
                  : '',
                count > 1 && last ? 'border-r-4' : 'border-r',
                over === path ? 'ring-1 ring-inset ring-accent' : '',
              ].join(' ')}
            >
              {count > 1 && first && (
                <button
                  type="button"
                  title={groupLabel}
                  aria-label={groupLabel}
                  aria-expanded={!tab.collapsed}
                  onClick={() => toggleGroup(root)}
                  className="flex shrink-0 cursor-pointer items-center gap-0.5 px-1.5 text-blue hover:bg-border"
                >
                  <Chevron size={13} />
                  <span className="rounded bg-blue/15 px-1 text-[11px] tabular-nums">
                    {count}
                  </span>
                </button>
              )}
              <button
                type="button"
                title={linked ? `${label}\n${path}` : path}
                aria-current={selected ? 'page' : undefined}
                onAuxClick={(e) => {
                  if (e.button === 1) close(path)
                }}
                onClick={() => select(path)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 pr-1 text-left"
              >
                {(!first || count === 1) && (
                  <Icon
                    size={15}
                    className="ml-3 shrink-0"
                    style={{ color: selected ? THEME_COLORS.accent : THEME_COLORS.muted }}
                  />
                )}
                <span className="min-w-0">
                  {linked && first && (
                    <span className="block truncate text-[10px] text-muted">
                      {basename(root)}
                    </span>
                  )}
                  <span
                    className={[
                      'block truncate text-[13px]',
                      selected ? 'font-medium text-ink' : 'text-muted group-hover:text-ink',
                    ].join(' ')}
                  >
                    {label}
                  </span>
                </span>
              </button>
              <button
                type="button"
                title={selected ? `Close tab (${mod}+W)` : 'Close tab'}
                aria-label={`Close ${label}`}
                onClick={() => close(path)}
                className="icon-button w-7 enabled:hover:bg-border"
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
          className="icon-button w-8"
        >
          <ChevronDown size={16} />
        </button>
      )}
      {showNewTab && (
        <button
          type="button"
          title={`New tab (${mod}+T)`}
          onClick={() => select(null)}
          className="icon-button w-8"
        >
          <Plus size={16} />
        </button>
      )}
    </nav>
  )
}
