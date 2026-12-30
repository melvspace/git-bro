import {
  GRAPH_AUTHOR_THRESHOLD,
  type Commit,
  type GraphRow,
  type RepositorySnapshot,
} from '@git3/contracts'
import { useVirtualizer } from '@tanstack/react-virtual'
import {
  ChevronsDownUp,
  ChevronsUpDown,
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
import type { RevisionDropHandler } from '../revisions/RevisionHandle'
import { CollapsedLane } from './CollapsedLane'
import { CommitRow } from './CommitRow'
import { COMMIT_ROW_HEIGHT, CommitGraph } from './CommitGraph'
import { useGraphViewport } from './useGraphViewport'
import { useHistoryPages } from './useHistoryPages'
import { useLaneFolding } from './useLaneFolding'

const EMPTY_REFS: string[] = []

export interface HistoryPanelHandle {
  readonly focusSearch: () => void
  readonly reveal: (ref: string) => void
  readonly showRef: (ref: string | null) => void
}

export const HistoryPanel = forwardRef<
  HistoryPanelHandle,
  {
    repo: RepositorySnapshot
    selectedCommit: Commit | null
    onSelect: (commit: Commit) => void
    onMenu: (commit: Commit, pos: { x: number; y: number }) => void
    onRefMenu: (ref: string, pos: { x: number; y: number }) => void
    onBranch: (ref: string) => void
    onDrop: RevisionDropHandler
  }
>(function HistoryPanel(
  { repo, selectedCommit, onSelect, onMenu, onRefMenu, onBranch, onDrop },
  ref,
) {
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const listScrollRef = useRef<HTMLDivElement | null>(null)
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<string | null>(null)

  const {
    rows: history,
    lanes,
    nextOffset,
    loading,
    error,
    filter,
    loadPage,
  } = useHistoryPages({
    repo,
    query,
    scope,
    setScope,
  })
  const pendingTip = useRef<string | null>(null)

  useEffect(() => {
    if (!pendingTip.current || loading) return

    const tip = history[0]

    if (tip && tip.commit.id === pendingTip.current) {
      pendingTip.current = null
      onSelect(tip.commit)
    }
  }, [loading, history, onSelect])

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

  const graph = useGraphViewport(lanes, Boolean(filter))
  const { viewport, containerWidth, fitGraph, revealLane } = graph
  const geometry = viewport?.geometry
  const resizable = geometry && geometry.minWidth < geometry.maxWidth

  const {
    rows,
    runs,
    counts,
    indices,
    selectedIndex,
    toggleRun,
    toggleAll,
  } = useLaneFolding({
    root: repo.root,
    history,
    labels: refsByCommit,
    head: repo.head,
    selected: error ? null : selectedCommit?.id ?? null,
    list: listScrollRef,
    filtering: Boolean(filter),
  })
  const collapsed = counts.size > 0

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
      revealLane(row.lane)
    },
    [onSelect, revealLane],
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

      const index = indices.get(targetId) ?? -1

      if (index < 0 || filter.length > 0) {
        showRef(refName)
        pendingTip.current = targetId

        return
      }

      handleSelectRow(rows[index]!)
      virtualizer.scrollToIndex(index, { align: 'center' })
    },
    [repo.refs, indices, rows, filter.length, showRef, handleSelectRow, virtualizer],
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

  const handleVerticalScroll = () => {
    const el = listScrollRef.current

    if (!el || loading || error !== null || nextOffset === null) return

    if (el.scrollHeight - el.scrollTop - el.clientHeight < 350) {
      void loadPage(nextOffset)
    }
  }

  // Give every title the same starting edge whenever a lane can be folded.
  const graphWidth = geometry?.width ?? 0
  const gutterWidth = runs.size > 0 ? COMMIT_ROW_HEIGHT : geometry ? 12 : 16
  const contentWidth = Math.round(containerWidth - (geometry?.titleStart ?? 12))
  const showAuthor = contentWidth >= GRAPH_AUTHOR_THRESHOLD
  const showDate = contentWidth >= 340

  // Reserve metadata progressively so crossing a breakpoint never widens the badges.
  const authorWidth = Math.max(0, Math.min(110, contentWidth - 350))
  const dateWidth = Math.max(0, Math.min(84, contentWidth - 256))
  const titleWidth = Math.round(containerWidth - graphWidth - gutterWidth)
  const messageWidth = titleWidth - authorWidth - dateWidth - 20
  const refWidth = Math.max(50, Math.min(352, messageWidth * 0.46))
  const items = virtualizer.getVirtualItems()
  const first = items[0]?.index ?? 0
  const end = Math.min(rows.length, (items.at(-1)?.index ?? -1) + 1)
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

    if (!counts.has(row.commit.id)) handleSelectRow(row)

    virtualizer.scrollToIndex(index, { align: 'auto' })
    listScrollRef.current
      ?.querySelector<HTMLElement>(
        `[data-commit-index="${index}"] [data-history-entry]`,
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
              {runs.size > 0 && (
                <button
                  type="button"
                  title={collapsed ? 'Expand all lanes' : 'Collapse long lanes'}
                  aria-pressed={collapsed}
                  onClick={toggleAll}
                  className="icon-button w-7 aria-pressed:bg-raised aria-pressed:text-accent"
                >
                  {collapsed ? <ChevronsUpDown size={16} /> : <ChevronsDownUp size={16} />}
                </button>
              )}
              {geometry?.canToggleFit && (
                <button
                  type="button"
                  title={fitGraph ? 'Restore graph width' : `Fit all ${lanes} lanes`}
                  onClick={graph.toggleFitGraph}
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
                {history.length}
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
        ref={graph.containerRef}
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
              onKeyDown={moveFocus}
              className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden [overflow-anchor:none]"
            >
              <div
                style={{
                  '--graph-width': graphWidth + 'px',
                  '--commit-gutter': gutterWidth + 'px',
                  '--ref-width': refWidth + 'px',
                  height: virtualizer.getTotalSize(),
                  position: 'relative',
                  width: '100%',
                } as CSSProperties}
              >
                {items.map((vRow) => {
                  const row = rows[vRow.index]
                  const id = row?.commit.id
                  const run = id ? runs.get(id) : undefined

                  return (
                    <div
                      key={id ?? 'load-more'}
                      data-commit-index={row ? vRow.index : undefined}
                      style={{
                        position: 'absolute',
                        top: vRow.start,
                        left: 0,
                        width: '100%',
                        height: vRow.size,
                      }}
                    >
                      {!row ? (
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
                      ) : run && counts.has(row.commit.id) ? (
                        <CollapsedLane
                          run={run}
                          selected={vRow.index === selectedIndex ? selectedCommit : null}
                          focusable={vRow.index === focusIndex}
                          onExpand={toggleRun}
                        />
                      ) : (
                        <CommitRow
                          repo={repo}
                          row={row}
                          runCount={run?.first.id === id ? run?.count : undefined}
                          onCollapse={toggleRun}
                          refs={refsByCommit.get(row.commit.id) ?? EMPTY_REFS}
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
                {viewport && first < end && (
                  <CommitGraph
                    rows={rows}
                    first={first}
                    end={end}
                    viewport={viewport}
                    head={repo.head}
                    counts={counts}
                  />
                )}
              </div>
            </div>

            {/* Keep the last row stationary when the scrollbar reaches its limit. */}
            {geometry && (resizable || geometry.maxOffset > 0) && (
              <div className="h-3 shrink-0">
                {geometry.maxOffset > 0 && (
                  <div
                    ref={graph.hScrollRef}
                    onScroll={graph.handleGraphScroll}
                    style={{ width: geometry.width }}
                    className="h-full overflow-x-auto overflow-y-hidden border-t border-edge bg-panel"
                  >
                    <div style={{ width: geometry.contentWidth, height: 1 }} />
                  </div>
                )}
              </div>
            )}

            {geometry && rows.length > 0 && resizable && (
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
                  onDrag={graph.handleGraphResize}
                  onEnd={graph.handleGraphResizeEnd}
                  onReset={geometry.canToggleFit ? graph.toggleFitGraph : undefined}
                />
              </>
            )}
          </>
        )}
      </div>
    </section>
  )
})
