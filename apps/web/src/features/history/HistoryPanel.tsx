import {
  GRAPH_AUTHOR_THRESHOLD,
  computeGraphGeometry,
  revealGraphLane,
  type Commit,
  type GraphRow,
  type RepositorySnapshot,
} from '@git3/contracts'
import { useVirtualizer } from '@tanstack/react-virtual'
import {
  FoldHorizontal,
  GitBranch,
  GitGraph,
  Loader2,
  RefreshCw,
  SearchX,
  UnfoldHorizontal,
  X,
} from 'lucide-react'
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { shortcutLabel } from '../../api/bridge'
import { SearchField } from '../../components/ui/SearchField'
import { SplitHandle } from '../../components/ui/SplitHandle'
import { useKeepVisible } from '../../components/ui/useKeepVisible'
import { usePreferencesStore } from '../../state/preferences-store'
import type { RevisionDropHandler } from '../revisions/RevisionHandle'
import { CommitRow } from './CommitRow'
import { COMMIT_ROW_HEIGHT, createGraphViewport } from './GraphCanvasRow'
import { useHistoryPages } from './useHistoryPages'

export interface HistoryPanelHandle {
  readonly focusSearch: () => void
  readonly reveal: (ref: string) => void
  readonly showRef: (ref: string | null) => void
}

export const HistoryPanel = forwardRef<
  HistoryPanelHandle,
  {
    repo: RepositorySnapshot
    selectedCommitId: string | null
    onSelect: (commit: Commit) => void
    onMenu: (commit: Commit, pos: { x: number; y: number }) => void
    onRefMenu: (ref: string, pos: { x: number; y: number }) => void
    onBranch: (ref: string) => void
    onDrop: RevisionDropHandler
  }
>(function HistoryPanel(
  { repo, selectedCommitId, onSelect, onMenu, onRefMenu, onBranch, onDrop },
  ref,
) {
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const listScrollRef = useRef<HTMLDivElement | null>(null)
  const hScrollRef = useRef<HTMLDivElement | null>(null)

  const [containerWidth, setContainerWidth] = useState(640)
  const [graphWidth, setGraphWidth] = useState<number | null>(() =>
    usePreferencesStore.getState().getInt('graphWidth'),
  )
  const [fitGraph, setFitGraph] = useState<boolean>(
    () => usePreferencesStore.getState().getInt('fitGraph') === 1,
  )
  const graphWidthRef = useRef<number | null>(graphWidth)
  const fitGraphRef = useRef<boolean>(fitGraph)
  graphWidthRef.current = graphWidth
  fitGraphRef.current = fitGraph
  const [graphOffset, setGraphOffset] = useState(0)
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<string | null>(null)

  const { rows, lanes, nextOffset, loading, error, filter, loadPage } = useHistoryPages({
    repo,
    query,
    scope,
    setScope,
  })
  const pendingTip = useRef<string | null>(null)

  useEffect(() => {
    if (!pendingTip.current || loading) return

    const tip = rows[0]

    if (tip && tip.commit.id === pendingTip.current) {
      pendingTip.current = null
      onSelect(tip.commit)
    }
  }, [loading, rows, onSelect])

  const refsByCommit = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const [refName, commitId] of Object.entries(repo.refs)) {
      let group = map.get(commitId)
      if (!group) {
        group = []
        map.set(commitId, group)
      }
      if (refName === repo.currentRef) group.unshift(refName)
      else group.push(refName)
    }
    return map
  }, [repo.refs, repo.currentRef])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) setContainerWidth(entry.contentRect.width)
    })
    observer.observe(el)
    setContainerWidth(el.clientWidth)
    return () => observer.disconnect()
  }, [])

  const geometry = useMemo(() => {
    if (filter.length > 0) return null

    return computeGraphGeometry(
      lanes,
      containerWidth,
      {
        pixelRatio: window.devicePixelRatio || 1,
        preferredWidth: graphWidth,
        fitAll: fitGraph,
      },
    )
  }, [filter.length, lanes, containerWidth, graphWidth, fitGraph])

  const viewport = useMemo(
    () => geometry && createGraphViewport(geometry, graphOffset),
    [geometry, graphOffset],
  )

  useEffect(() => {
    if (!geometry || geometry.maxOffset === 0) {
      setGraphOffset(0)
      if (hScrollRef.current) hScrollRef.current.scrollLeft = 0
    } else if (graphOffset > geometry.maxOffset) {
      setGraphOffset(geometry.maxOffset)
      if (hScrollRef.current) hScrollRef.current.scrollLeft = geometry.maxOffset
    }
  }, [geometry, graphOffset])

  const selectedIndex = useMemo(
    () => selectedCommitId && !error
      ? rows.findIndex((row) => row.commit.id === selectedCommitId)
      : -1,
    [rows, selectedCommitId, error],
  )
  useKeepVisible(listScrollRef, {
    index: selectedIndex,
    itemSize: COMMIT_ROW_HEIGHT,
  })

  const totalCount = rows.length + (nextOffset !== null ? 1 : 0)
  const virtualizer = useVirtualizer({
    count: totalCount,
    getScrollElement: () => listScrollRef.current,
    estimateSize: () => COMMIT_ROW_HEIGHT,
    overscan: 12,
  })

  const handleSelectRow = useCallback(
    (row: GraphRow) => {
      onSelect(row.commit)

      if (geometry && geometry.maxOffset > 0 && hScrollRef.current) {
        const target = revealGraphLane(
          geometry,
          row.lane,
          graphOffset,
        )

        if (target !== graphOffset) {
          hScrollRef.current.scrollTo({ left: target, behavior: 'smooth' })
        }
      }
    },
    [onSelect, geometry, graphOffset],
  )

  const showRef = useCallback((refName: string | null) => {
    if (listScrollRef.current) listScrollRef.current.scrollTop = 0

    pendingTip.current = null
    setQuery('')
    setScope(refName)
  }, [])

  const reveal = useCallback(
    (refName: string) => {
      const targetId = repo.refs[refName]
      if (!targetId) return
      const index = rows.findIndex((r) => r.commit.id === targetId)
      if (index < 0 || filter.length > 0) {
        showRef(refName)
        pendingTip.current = targetId

        return
      }
      handleSelectRow(rows[index]!)
      virtualizer.scrollToIndex(index, { align: 'center' })
    },
    [repo.refs, rows, filter.length, showRef, handleSelectRow, virtualizer],
  )

  useImperativeHandle(
    ref,
    () => ({
      focusSearch: () => {
        searchInputRef.current?.focus()
        searchInputRef.current?.select()
      },
      reveal,
      showRef,
    }),
    [reveal, showRef],
  )

  const toggleFitGraph = () => {
    const next = !fitGraph
    fitGraphRef.current = next
    setFitGraph(next)
    usePreferencesStore.getState().save('fitGraph', next ? 1 : 0)
  }

  const handleGraphResize = (delta: number) => {
    if (!geometry || delta === 0) return

    const start = fitGraphRef.current
      ? geometry.width
      : (graphWidthRef.current ?? geometry.width)
    const clampedStart = Math.min(geometry.maxWidth, Math.max(geometry.minWidth, start))
    const next = Math.min(
      geometry.maxWidth,
      Math.max(geometry.minWidth, clampedStart + delta),
    )

    if (next === clampedStart) return

    graphWidthRef.current = next
    fitGraphRef.current = false
    setGraphWidth(next)
    setFitGraph(false)
  }

  const handleGraphResizeEnd = () => {
    const width = graphWidthRef.current
    if (width === null || fitGraphRef.current) return
    const prefs = usePreferencesStore.getState()
    prefs.save('graphWidth', Math.round(width))
    if (prefs.getInt('fitGraph') === 1) prefs.save('fitGraph', 0)
  }

  const handleVerticalScroll = () => {
    const el = listScrollRef.current
    if (!el || loading || error !== null || nextOffset === null) return
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 350) {
      void loadPage(nextOffset)
    }
  }

  const handleWheelPan = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!geometry || geometry.maxOffset === 0 || !hScrollRef.current) return
    const localX = e.clientX - e.currentTarget.getBoundingClientRect().left
    if (localX >= geometry.width) return
    if (!e.shiftKey && Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
    const delta = e.shiftKey ? e.deltaY : e.deltaX
    if (delta === 0) return
    e.preventDefault()
    hScrollRef.current.scrollLeft += delta
    setGraphOffset(hScrollRef.current.scrollLeft)
  }

  const contentWidth = Math.round(containerWidth - (geometry?.titleStart ?? 12))
  const showAuthor = contentWidth >= GRAPH_AUTHOR_THRESHOLD
  const showDate = contentWidth >= 340

  // Reserve metadata progressively so crossing a breakpoint never widens the badges.
  const authorWidth = Math.max(0, Math.min(110, contentWidth - 350))
  const dateWidth = Math.max(0, Math.min(84, contentWidth - 256))
  const messageWidth = contentWidth - authorWidth - dateWidth - 24
  const refWidth = Math.max(50, Math.min(352, messageWidth * 0.46))
  const items = virtualizer.getVirtualItems()
  const selectedItem = items.find(
    (item) => item.index === selectedIndex,
  )
  const focusIndex = selectedItem?.index ?? virtualizer.range?.startIndex ?? 0

  const moveFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return

    const target = (event.target as Element).closest<HTMLElement>(
      '[data-commit-index]',
    )

    if (!target) return

    event.preventDefault()
    const delta = event.key === 'ArrowDown' ? 1 : -1
    const index = Number(target.dataset.commitIndex) + delta
    const row = rows[index]

    if (!row) return

    handleSelectRow(row)
    virtualizer.scrollToIndex(index, { align: 'auto' })
    listScrollRef.current
      ?.querySelector<HTMLElement>(
        `[data-commit-index="${index}"] [role="button"]`,
      )
      ?.focus({ preventScroll: true })
  }

  return (
    <section
      aria-label="Commit history"
      className="flex h-full min-w-0 flex-1 flex-col bg-base"
    >
      <SearchField
        inputRef={searchInputRef}
        value={query}
        onChange={(v) => {
          pendingTip.current = null
          setQuery(v)

          if (listScrollRef.current) listScrollRef.current.scrollTop = 0
        }}
        placeholder="Search commits, authors or refs"
        shortcut={containerWidth >= 430 ? shortcutLabel('F') : undefined}
        trailing={
          loading ? (
            <Loader2 size={14} className="animate-spin text-muted" />
          ) : (
            <div className="desktop-toolbar flex h-full items-center gap-1.5">
              {geometry?.canToggleFit && (
                <button
                  type="button"
                  title={fitGraph ? 'Restore graph width' : `Fit all ${lanes} lanes`}
                  onClick={toggleFitGraph}
                  className="icon-button w-7"
                >
                  {fitGraph ? (
                    <UnfoldHorizontal size={15} className="text-accent" />
                  ) : (
                    <FoldHorizontal size={15} className="text-muted" />
                  )}
                </button>
              )}
              <span
                role="status"
                title="Loaded commits"
                className="font-mono text-[12px] text-muted tabular-nums"
              >
                {rows.length}
                {nextOffset === null ? '' : '+'}
                <span className="sr-only"> commits</span>
              </span>
            </div>
          )
        }
      />

      <div className="h-px shrink-0 bg-edge" />

      {scope && (
        <button
          type="button"
          title="Show all refs"
          onClick={() => showRef(null)}
          className="flex h-[34px] w-full shrink-0 items-center gap-2 border-b border-edge bg-raised/70 px-3 text-left hover:bg-hover/60 cursor-pointer"
        >
          <GitBranch size={15} className="shrink-0 text-muted" />
          <span className="min-w-0 flex-1 truncate text-[13px] text-ink">
            {scope.split('/').slice(2).join('/')}
          </span>
          <span title="Show all refs" className="text-muted">
            <X size={14} />
          </span>
        </button>
      )}

      <div
        ref={containerRef}
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        {error ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="max-w-md text-[13px] text-ink select-text">{error}</p>
            <button
              type="button"
              onClick={() => void loadPage(nextOffset ?? 0)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium text-ink hover:bg-hover cursor-pointer"
            >
              <RefreshCw size={15} />
              <span>Retry</span>
            </button>
          </div>
        ) : rows.length === 0 && !loading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 overflow-auto p-5 text-center text-muted">
            {filter ? <SearchX size={26} /> : <GitGraph size={26} />}
            <h2 className="font-semibold text-ink">
              {filter ? 'No matching commits' : 'No commits yet'}
            </h2>
            {filter ? (
              <button
                type="button"
                className="button-plain"
                onClick={() => {
                  setQuery('')
                  searchInputRef.current?.focus()
                }}
              >
                Clear search
              </button>
            ) : (
              <p className="max-w-[250px] leading-relaxed">
                Stage files in Changes and create your first commit to see it here.
              </p>
            )}
          </div>
        ) : (
          <>
            <div
              ref={listScrollRef}
              onScroll={handleVerticalScroll}
              onWheel={handleWheelPan}
              onKeyDown={moveFocus}
              className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden [overflow-anchor:none]"
            >
              <div
                style={{
                  '--ref-width': refWidth + 'px',
                  height: virtualizer.getTotalSize(),
                  position: 'relative',
                  width: '100%',
                } as CSSProperties}
              >
                {items.map((vRow) => {
                  const isLoadMore = vRow.index === rows.length
                  return (
                    <div
                      key={vRow.key}
                      data-commit-index={isLoadMore ? undefined : vRow.index}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: vRow.size,
                        transform: `translateY(${vRow.start}px)`,
                      }}
                    >
                      {isLoadMore ? (
                        <div className="flex h-full items-center justify-center">
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => void loadPage(nextOffset!)}
                            className="rounded-md px-3 py-1 text-[13px] font-medium text-ink hover:bg-hover disabled:opacity-50 cursor-pointer"
                          >
                            {loading ? 'Loading…' : 'Load older commits'}
                          </button>
                        </div>
                      ) : (
                        <CommitRow
                          repo={repo}
                          row={rows[vRow.index]!}
                          refs={refsByCommit.get(rows[vRow.index]!.commit.id) ?? []}
                          viewport={viewport}
                          selected={vRow.index === selectedIndex}
                          focusable={vRow.index === focusIndex}
                          wideRefs={refWidth >= 245}
                          showAuthor={showAuthor}
                          showDate={showDate}
                          onSelect={handleSelectRow}
                          onMenu={onMenu}
                          onRefMenu={onRefMenu}
                          onBranch={onBranch}
                          onDrop={onDrop}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {geometry && geometry.maxOffset > 0 && (
              <div
                ref={hScrollRef}
                onScroll={(e) => setGraphOffset(e.currentTarget.scrollLeft)}
                style={{ width: geometry.width }}
                className="h-3 shrink-0 overflow-x-auto overflow-y-hidden border-t border-edge bg-panel"
              >
                <div style={{ width: geometry.contentWidth, height: 1 }} />
              </div>
            )}

            {geometry && rows.length > 0 && geometry.minWidth < geometry.maxWidth && (
              <>
                <div
                  style={{ left: geometry.width }}
                  className="pointer-events-none absolute top-0 bottom-0 w-px bg-edge"
                />
                <SplitHandle
                  axis="horizontal"
                  label="Resize commit graph"
                  min={geometry.minWidth}
                  max={geometry.maxWidth}
                  offset={geometry.width}
                  onDrag={handleGraphResize}
                  onEnd={handleGraphResizeEnd}
                  onReset={geometry.canToggleFit ? toggleFitGraph : undefined}
                />
              </>
            )}
          </>
        )}
      </div>
    </section>
  )
})
