import {
  createFilteredGraphRow,
  layoutGraph,
  type GraphRow,
  type LogPage,
  type RepositorySnapshot,
} from '@git3/contracts'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../api/client'

export function useHistoryPages({
  repo,
  query,
  scope,
  setScope,
}: {
  repo: RepositorySnapshot
  query: string
  scope: string | null
  setScope: (scope: string | null) => void
}) {
  const [rows, setRows] = useState<GraphRow[]>([])
  const [nextOffset, setNextOffset] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const generation = useRef(0)
  const filter = query.trim().toLowerCase()
  const lanes = useMemo(
    () => rows.reduce((max, row) => Math.max(max, row.extent), 1),
    [rows],
  )

  const applyPage = useCallback(
    (page: LogPage, replace: boolean) => {
      setRows((previous) => {
        const base = replace ? [] : previous
        const batch = filter
          ? page.commits.map(createFilteredGraphRow)
          : layoutGraph(page.commits, base.at(-1)?.after)

        return [...base, ...batch]
      })
      setNextOffset(page.next)
      setLoading(false)
    },
    [filter],
  )

  const loadPage = useCallback(
    async (offset: number) => {
      const token = ++generation.current
      setLoading(true)
      setError(null)

      const matchingRefs: string[] = []

      if (filter) {
        for (const [refName, commitId] of Object.entries(repo.refs)) {
          const shortName = refName
            .split('/')
            .slice(2)
            .join('/')
            .toLowerCase()

          if (shortName.includes(filter)) matchingRefs.push(commitId)
        }
      }

      try {
        const page = await api.logPage({
          root: repo.root,
          offset,
          tips: repo.historyTips,
          query: filter,
          revision: scope ? (repo.refs[scope] ?? null) : null,
          matchingRefs,
        })

        if (token === generation.current) applyPage(page, offset === 0)
      } catch (err) {
        if (token !== generation.current) return

        setLoading(false)
        setError(err instanceof Error ? err.message : String(err))
      }
    },
    [repo, scope, filter, applyPage],
  )

  // A refresh with unchanged tips should keep already loaded pages and scroll position.
  const historyKey = useMemo(
    () => JSON.stringify([repo.root, repo.head, repo.currentRef, repo.refs]),
    [repo.root, repo.head, repo.currentRef, repo.refs],
  )

  useEffect(() => {
    generation.current += 1
    setError(null)

    if (scope && !repo.refs[scope]) {
      setScope(null)

      return
    }

    if (!filter && !scope) {
      applyPage(repo.firstPage, true)

      return
    }

    setRows([])
    setNextOffset(null)
    setLoading(true)

    const timer = setTimeout(() => void loadPage(0), filter ? 180 : 0)

    return () => {
      clearTimeout(timer)
      generation.current += 1
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyKey, filter, scope])

  return { rows, lanes, nextOffset, loading, error, filter, loadPage }
}
