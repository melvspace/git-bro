import type { RefGroupId, RefNode } from '@git3/contracts'
import { useVirtualizer } from '@tanstack/react-virtual'
import { ChevronDown, ChevronRight } from 'lucide-react'
import {
  Fragment,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { SplitHandle } from '../../components/ui/SplitHandle'
import { revealOffset, useKeepVisible } from '../../components/ui/useKeepVisible'
import { usePreferencesStore } from '../../state/preferences-store'
import {
  layoutSections,
  readWeights,
  resizeSections,
  rowHeight,
  type RefSection,
  type SectionWeights,
} from './section-layout'

type Positions = Map<RefGroupId, { offset: number; checkout?: string }>
type RenderRow = (node: RefNode) => ReactNode

function RefList({
  section,
  height,
  current,
  checkout,
  positions,
  renderRow,
}: {
  section: RefSection
  height: number
  current?: string
  checkout: string
  positions?: Positions
  renderRow: RenderRow
}) {
  const { header, rows } = section
  const list = useRef<HTMLDivElement>(null)
  const size = rowHeight(header.group)
  const index = useMemo(
    () => current ? rows.findIndex((node) => node.path === current) : -1,
    [current, rows],
  )
  const saved = positions?.get(header.group)
  const revealed = useRef(saved?.checkout)
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => list.current,
    estimateSize: () => size,
    initialRect: { height, width: 0 },
    initialOffset: saved?.offset ?? 0,
    overscan: 6,
  })

  useLayoutEffect(() => {
    const element = list.current

    if (!element || !positions) return

    return () => {
      positions.set(header.group, {
        offset: element.scrollTop,
        checkout: revealed.current,
      })
    }
  }, [positions, header.group])

  useLayoutEffect(() => {
    const element = list.current

    if (!element || index < 0 || checkout === revealed.current) return

    element.scrollTop = revealOffset(
      element.scrollTop,
      height,
      index,
      size,
    )
    revealed.current = checkout
  }, [checkout, height, index, size])

  useKeepVisible(list, { index, itemSize: size })

  return (
    <div
      ref={list}
      role="region"
      aria-label={header.name}
      style={{ height }}
      className="overflow-x-hidden overflow-y-auto overscroll-contain [overflow-anchor:none]"
    >
      <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((item) => {
          const node = rows[item.index]!

          return (
            <div
              key={node.path}
              className="absolute inset-x-0 top-0"
              style={{ height: size, transform: `translateY(${item.start}px)` }}
            >
              {renderRow(node)}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function RefSections({
  sections,
  root,
  currentRef,
  filter,
  onToggle,
  renderRow,
}: {
  sections: RefSection[]
  root: string
  currentRef: string
  filter: string
  onToggle: (group: RefGroupId, open: boolean) => void
  renderRow: RenderRow
}) {
  const column = useRef<HTMLDivElement>(null)
  const [positions] = useState<Positions>(() => new Map())
  const [height, setHeight] = useState(0)
  const [preferred, setPreferred] = useState<RefGroupId>('refs/heads')
  const sizeKey = `refSizes:${root}`
  const [weights, setWeights] = useState<SectionWeights>(() =>
    readWeights(usePreferencesStore.getState().getStrings(sizeKey)),
  )
  const [filteredWeights, setFilteredWeights] = useState<SectionWeights>(
    () => new Map(),
  )
  const activeWeights = filter ? filteredWeights : weights
  const latest = useRef(activeWeights)
  latest.current = activeWeights

  useLayoutEffect(() => {
    const element = column.current

    if (!element) return

    const resize = (extent: number) => {
      if (extent > 0) setHeight(Math.floor(extent))
    }

    resize(element.clientHeight)
    const observer = new ResizeObserver(([entry]) => {
      if (entry) resize(entry.contentRect.height)
    })
    observer.observe(element)

    return () => observer.disconnect()
  }, [])

  const layout = (sizes: SectionWeights) => layoutSections(
    sections,
    height,
    preferred,
    sizes,
  )

  const { panes, headerHeight, splits } = layout(activeWeights)

  const changeWeights = (next: SectionWeights) => {
    latest.current = next

    if (filter) setFilteredWeights(next)
    else setWeights(next)
  }

  const persist = () => {
    if (filter) return

    const saved = Array.from(latest.current)
      .flatMap(([id, value]) => [id, String(value)])
    usePreferencesStore.getState().save(sizeKey, saved)
  }

  return (
    <div ref={column} className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
      {!panes.length && (
        <div className="p-4 text-[13px] text-muted" role="status">
          {filter ? 'No matching refs' : 'No branches or tags yet'}
        </div>
      )}
      {panes.map((pane) => {
        const { id, header } = pane
        const open = pane.height > 0
        const empty = !header.count && !header.folders.size
        const current = id === 'worktrees' ? root : id === 'refs/heads' ? currentRef : undefined
        const Chevron = open ? ChevronDown : ChevronRight

        return (
          <Fragment key={id}>
            <button
              type="button"
              aria-expanded={open}
              aria-label={header.name}
              disabled={empty}
              style={{ height: headerHeight }}
              className="flex w-full cursor-pointer items-center gap-1.5 border-t border-edge bg-raised/70 px-2.5 text-left text-muted transition-colors first:border-t-0 enabled:hover:bg-hover enabled:hover:text-ink disabled:opacity-65"
              onClick={() => {
                if (!open) setPreferred(id)

                onToggle(id, open)
              }}
            >
              <Chevron size={13} className={empty ? 'invisible' : 'shrink-0'} />
              <span className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-[0.06em]">
                {header.name}
              </span>
              <span className="rounded bg-base/60 px-1.5 py-px font-mono text-[11px] tabular-nums">
                {header.count}
              </span>
            </button>
            {open && (
              <RefList
                key={filter}
                section={pane}
                height={pane.height}
                current={filter ? undefined : current}
                checkout={currentRef}
                positions={filter ? undefined : positions}
                renderRow={renderRow}
              />
            )}
          </Fragment>
        )
      })}
      {splits.map(({ first, up, down }) => (
        <SplitHandle
          key={first.id}
          axis="vertical"
          label={`Resize ${first.header.name}`}
          offset={first.bottom}
          min={first.bottom - up}
          max={first.bottom + down}
          onDrag={(delta) => {
            const next = resizeSections(
              layout(latest.current),
              first.id,
              delta,
              latest.current,
            )
            changeWeights(next)
          }}
          onEnd={persist}
          onReset={() => {
            changeWeights(new Map())
            persist()
          }}
        />
      ))}
    </div>
  )
}
