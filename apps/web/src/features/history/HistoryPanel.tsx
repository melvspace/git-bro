import {
  GRAPH_AUTHOR_THRESHOLD,
  computeGraphGeometry,
  createFilteredGraphRow,
  layoutGraph,
  revealGraphLane,
  type Commit,
  type GraphRow,
  type LogPage,
  type RepositorySnapshot,
} from '@git-bro/contracts'
import {
  FoldHorizontal,
  GitBranch,
  Loader2,
  RefreshCw,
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
} from 'react'
import { api } from '../../api/client'
import { SearchField } from '../../components/ui/SearchField'
import { SplitHandle } from '../../components/ui/SplitHandle'
import { usePreferencesStore } from '../../state/preferences-store'
import type { RevisionDropHandler } from '../revisions/RevisionHandle'
import { CommitRow } from './CommitRow'
import { COMMIT_ROW_HEIGHT } from './GraphCanvasRow'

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
  const [graphOffset, setGraphOffset] = useState(0)

  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<string | null>(null)
  const [rows, setRows] = useState<GraphRow[]>([])
  const [lanes, setLanes] = useState(1)
  const [nextOffset, setNextOffset] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const generationRef = useRef(0)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const filter = query.trim().toLowerCase()

  const refsByCommit = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const [refName, commitId] of Object.entries(repo.refs)) {
      let group = map.get(commitId)
      if (!group) {
        group = []
        map.set(commitId, group)
      }
      if (refName === repo.currentRef) {
        group.unshift(refName)
      } else {
        group.push(refName)
      }
    }
    return map
  }, [repo.refs, repo.currentRef])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width)
      }
    })
    observer.observe(el)
    setContainerWidth(el.clientWidth)
    return () => observer.disconnect()
  }, [])

  const applyPage = useCallback(
    (page: LogPage, replace: boolean, currentFilter: string) => {
      setRows((prev) => {
        const baseRows = replace ? [] : prev
        const initialLanes = baseRows.length > 0 ? baseRows[baseRows.length - 1]!.after : []
        const batch =
          currentFilter.length === 0
            ? layoutGraph(page.commits, initialLanes)
            : page.commits.map(createFilteredGraphRow)
        const combined = [...baseRows, ...batch]
        let maxLanes = 1
        for (const r of combined) {
          if (r.extent > maxLanes) maxLanes = r.extent
        }
        setLanes(maxLanes)
        return combined
      })
      setNextOffset(page.next)
      setLoading(false)
    },
    [],
  )

  const loadPage = useCallback(
    async (
      offset: number,
      options?: { replace?: boolean; selectTip?: boolean; scopeRef?: string | null; filterText?: string },
    ) => {
      const activeScope = options?.scopeRef !== undefined ? options.scopeRef : scope
      const activeFilter = options?.filterText !== undefined ? options.filterText : filter
      const token = generationRef.current

      setLoading(true)
      setError(null)

      const matchingRefs: string[] = []
      if (activeFilter.length > 0) {
        for (const [refName, commitId] of Object.entries(repo.refs)) {
          const shortName = refName.split('/').slice(2).join('/').toLowerCase()
          if (shortName.includes(activeFilter)) {
            matchingRefs.push(commitId)
          }
        }
      }

      try {
        const page = await api.logPage({
          root: repo.root,
          offset,
          tips: repo.historyTips,
          query: activeFilter,
          revision: activeScope ? (repo.refs[activeScope] ?? null) : null,
          matchingRefs,
        })
        if (token !== generationRef.current) return
        applyPage(page, options?.replace ?? false, activeFilter)
        if (options?.selectTip && page.commits.length > 0) {
          onSelect(page.commits[0]!)
        }
      } catch (err) {
        if (token !== generationRef.current) return
        setLoading(false)
        setError(err instanceof Error ? err.message : String(err))
      }
    },
    [repo, scope, filter, applyPage, onSelect],
  )

  // Reset history whenever repo snapshot refs/head or search/scope changes
  const repoSignature = `${repo.root}:${repo.head ?? ''}:${repo.currentRef ?? ''}:${Object.keys(repo.refs).length}:${repo.firstPage.commits[0]?.id ?? ''}`

  useEffect(() => {
    if (scope && !repo.refs[scope]) {
      setScope(null)
      return
    }

    generationRef.current += 1
    if (debounceRef.current) clearTimeout(debounceRef.current)
    setError(null)

    if (filter.length === 0 && scope === null) {
      applyPage(repo.firstPage, true, '')
      return
    }

    setRows([])
    setNextOffset(null)
    setLanes(1)
    setLoading(true)
    debounceRef.current = setTimeout(
      () => {
        void loadPage(0, { replace: true, scopeRef: scope, filterText: filter })
      },
      filter.length === 0 ? 0 : 180,
    )

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repoSignature, filter, scope])

  const geometry = useMemo(() => {
    if (filter.length > 0) return null
    return computeGraphGeometry(lanes, containerWidth, {
      pixelRatio: window.devicePixelRatio || 1,
      preferredWidth: graphWidth,
      fitAll: fitGraph,
    })
  }, [filter.length, lanes, containerWidth, graphWidth, fitGraph])

  useEffect(() => {
    if (!geometry || geometry.maxOffset === 0) {
      setGraphOffset(0)
      if (hScrollRef.current) hScrollRef.current.scrollLeft = 0
    } else if (graphOffset > geometry.maxOffset) {
      setGraphOffset(geometry.maxOffset)
      if (hScrollRef.current) hScrollRef.current.scrollLeft = geometry.maxOffset
    }
  }, [geometry, graphOffset])

  const handleSelectRow = useCallback(
    (row: GraphRow) => {
      onSelect(row.commit)
      if (geometry && geometry.maxOffset > 0 && hScrollRef.current) {
        const target = revealGraphLane(geometry, row.lane, graphOffset)
        if (target !== graphOffset) {
          hScrollRef.current.scrollTo({ left: target, behavior: 'smooth' })
          setGraphOffset(target)
        }
      }
    },
    [onSelect, geometry, graphOffset],
  )

  const showRef = useCallback(
    (refName: string | null) => {
      if (listScrollRef.current) listScrollRef.current.scrollTop = 0
      setQuery('')
      setScope(refName)
      if (refName) {
        generationRef.current += 1
        void loadPage(0, { replace: true, selectTip: true, scopeRef: refName, filterText: '' })
      }
    },
    [loadPage],
  )

  const reveal = useCallback(
    (refName: string) => {
      const targetId = repo.refs[refName]
      if (!targetId) return
      const index = rows.findIndex((r) => r.commit.id === targetId)
      if (index < 0 || filter.length > 0) {
        showRef(refName)
        return
      }
      handleSelectRow(rows[index]!)
      if (listScrollRef.current) {
        const maxTop = Math.max(0, listScrollRef.current.scrollHeight - listScrollRef.current.clientHeight)
        listScrollRef.current.scrollTop = Math.min(index * COMMIT_ROW_HEIGHT, maxTop)
      }
    },
    [repo.refs, rows, filter.length, showRef, handleSelectRow],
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
    setFitGraph((prev) => {
      const next = !prev
      usePreferencesStore.getState().save('fitGraph', next ? 1 : 0)
      return next
    })
  }

  const handleGraphResize = (delta: number) => {
    if (!geometry || delta === 0) return
    const start = fitGraph ? geometry.width : (graphWidth ?? geometry.width)
    const clampedStart = Math.min(geometry.maxWidth, Math.max(geometry.minWidth, start))
    const next = Math.min(geometry.maxWidth, Math.max(geometry.minWidth, clampedStart + delta))
    setGraphWidth(next)
    setFitGraph(false)
  }

  const handleGraphResizeEnd = () => {
    if (graphWidth === null || fitGraph) return
    const prefs = usePreferencesStore.getState()
    prefs.save('graphWidth', Math.round(graphWidth))
    if (prefs.getInt('fitGraph') === 1) prefs.save('fitGraph', 0)
  }

  const handleVerticalScroll = () => {
    const el = listScrollRef.current
    if (!el || loading || error !== null || nextOffset === null) return
    const remaining = el.scrollHeight - el.scrollTop - el.clientHeight
    if (remaining < 350) {
      void loadPage(nextOffset)
    }
  }

  const handleWheelPan = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!geometry || geometry.maxOffset === 0 || !hScrollRef.current) return
    const rect = e.currentTarget.getBoundingClientRect()
    const localX = e.clientX - rect.left
    if (localX >= geometry.width) return
    if (!e.shiftKey && Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
    const delta = e.shiftKey ? e.deltaY : e.deltaX
    if (delta === 0) return
    e.preventDefault()
    hScrollRef.current.scrollLeft += delta
    setGraphOffset(hScrollRef.current.scrollLeft)
  }

  const contentWidth = containerWidth - (geometry?.titleStart ?? 12)
  const showAuthor = contentWidth >= GRAPH_AUTHOR_THRESHOLD
  const showDate = contentWidth >= 300

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col bg-base">
      <SearchField
        inputRef={searchInputRef}
        value={query}
        onChange={(v) => {
          setQuery(v)
          if (listScrollRef.current) listScrollRef.current.scrollTop = 0
        }}
        placeholder="Search commits, authors or refs"
        trailing={
          loading ? (
            <Loader2 size={14} className="animate-spin text-muted" />
          ) : (
            <div className="flex items-center gap-1.5">
              {filter.length === 0 && lanes > 1 && (
                <button
                  type="button"
                  title={fitGraph ? 'Restore graph width' : `Fit all ${lanes} lanes`}
                  onClick={toggleFitGraph}
                  className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-hover cursor-pointer"
                >
                  {fitGraph ? (
                    <UnfoldHorizontal size={15} className="text-accent" />
                  ) : (
                    <FoldHorizontal size={15} className="text-muted" />
                  )}
                </button>
              )}
              <span className="font-mono text-[12px] text-muted tabular-nums">
                {rows.length}
                {nextOffset === null ? '' : '+'}
              </span>
            </div>
          )
        }
      />

      <div className="h-px shrink-0 bg-edge" />

      {scope && (
        <button
          type="button"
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

      <div ref={containerRef} className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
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
          <div className="flex flex-1 items-center justify-center p-6 text-[13px] text-muted">
            {filter.length === 0 ? 'No commits yet' : 'No matching commits'}
          </div>
        ) : (
          <>
            <div
              ref={listScrollRef}
              onScroll={handleVerticalScroll}
              onWheel={handleWheelPan}
              className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
            >
              {rows.map((row) => (
                <CommitRow
                  key={row.commit.id}
                  repo={repo}
                  row={row}
                  refs={refsByCommit.get(row.commit.id) ?? []}
                  geometry={geometry}
                  graphOffset={graphOffset}
                  selected={selectedCommitId === row.commit.id}
                  showAuthor={showAuthor}
                  showDate={showDate}
                  onSelect={handleSelectRow}
                  onMenu={onMenu}
                  onRefMenu={onRefMenu}
                  onBranch={onBranch}
                  onDrop={onDrop}
                />
              ))}

              {nextOffset !== null && (
                <div className="flex h-9 items-center justify-center">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void loadPage(nextOffset)}
                    className="rounded-md px-3 py-1 text-[13px] font-medium text-ink hover:bg-hover disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? 'Loading…' : 'Load older commits'}
                  </button>
                </div>
              )}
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

            {geometry && rows.length > 0 && (
              <>
                <div
                  style={{ left: geometry.width }}
                  className="pointer-events-none absolute top-0 bottom-0 w-px bg-edge"
                />
                <SplitHandle
                  axis="horizontal"
                  offset={geometry.width}
                  onDrag={handleGraphResize}
                  onEnd={handleGraphResizeEnd}
                  onReset={toggleFitGraph}
                />
              </>
            )}
          </>
        )}
      </div>
    </section>
  )
})
