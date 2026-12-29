import {
  createFilteredGraphRow,
  layoutGraph,
  type Commit,
  type GraphRow,
  type LogPage,
  type RepositorySnapshot,
} from '@git-bro/contracts'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../../api/client'

export function useHistoryPages({
  repo,
  query,
  scope,
  setScope,
  onSelectTip,
}: {
  repo: RepositorySnapshot
  query: string
  scope: string | null
  setScope: (scope: string | null) => void
  onSelectTip: (commit: Commit) => void
}) {
  const [rows, setRows] = useState<GraphRow[]>([])
  const [lanes, setLanes] = useState(1)
  const [nextOffset, setNextOffset] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const generationRef = useRef(0)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const filter = query.trim().toLowerCase()

  const applyPage = useCallback((page: LogPage, replace: boolean, activeFilter: string) => {
    setRows((prev) => {
      const baseRows = replace ? [] : prev
      const initialLanes = baseRows.length > 0 ? baseRows[baseRows.length - 1]!.after : []
      const batch =
        activeFilter.length === 0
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
  }, [])

  const loadPage = useCallback(
    async (
      offset: number,
      options?: {
        replace?: boolean
        selectTip?: boolean
        scopeRef?: string | null
        filterText?: string
      },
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
          if (shortName.includes(activeFilter)) matchingRefs.push(commitId)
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
          onSelectTip(page.commits[0]!)
        }
      } catch (err) {
        if (token !== generationRef.current) return
        setLoading(false)
        setError(err instanceof Error ? err.message : String(err))
      }
    },
    [repo, scope, filter, applyPage, onSelectTip],
  )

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

  const loadRefImmediate = useCallback(
    (refName: string) => {
      generationRef.current += 1
      void loadPage(0, { replace: true, selectTip: true, scopeRef: refName, filterText: '' })
    },
    [loadPage],
  )

  return { rows, lanes, nextOffset, loading, error, filter, loadPage, loadRefImmediate }
}
