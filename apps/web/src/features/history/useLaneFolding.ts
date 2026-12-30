import type { GraphRow } from '@git3/contracts'
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { usePreferencesStore } from '../../state/preferences-store'
import { COMMIT_ROW_HEIGHT } from './CommitGraph'
import { findLaneRuns, projectHistory } from './lane-runs'

interface Anchor {
  id: string
  top: number
  focus: boolean
}

export function useLaneFolding({
  root,
  history,
  labels,
  head,
  selected,
  list,
  filtering,
}: {
  root: string
  history: readonly GraphRow[]
  labels: ReadonlyMap<string, readonly string[]>
  head: string | null
  selected: string | null
  list: RefObject<HTMLDivElement | null>
  filtering: boolean
}) {
  const key = `collapseLanes:${root}`
  const [collapse, setCollapse] = useState(
    () => usePreferencesStore.getState().getInt(key) === 1,
  )
  const [exceptions, setExceptions] = useState<Set<string>>(() => new Set())
  const anchor = useRef<Anchor | null>(null)
  const runs = useMemo(
    () => findLaneRuns(
      filtering ? [] : history,
      labels,
      head,
    ),
    [filtering, history, labels, head],
  )
  const { rows, counts, indices } = useMemo(
    () => projectHistory(
      history,
      runs,
      collapse,
      exceptions,
    ),
    [history, runs, collapse, exceptions],
  )
  const selectedIndex = selected ? indices.get(selected) ?? -1 : -1

  const remember = useCallback((runId?: string) => {
    const element = list.current

    if (!element) return

    const { scrollTop, clientHeight } = element
    const top = selectedIndex * COMMIT_ROW_HEIGHT
    const selectedVisible = top >= scrollTop
      && top + COMMIT_ROW_HEIGHT <= scrollTop + clientHeight
    const first = Math.ceil(scrollTop / COMMIT_ROW_HEIGHT)
    const revealSelection = runId
      && counts.has(runId)
      && indices.get(runId) === selectedIndex
    const id = revealSelection
      ? selected
      : runId ?? (selectedVisible ? selected : rows[first]?.commit.id)

    if (!id) return

    const index = indices.get(id)

    if (index === undefined) return

    anchor.current = {
      id,
      top: index * COMMIT_ROW_HEIGHT - scrollTop,
      focus: Boolean(runId),
    }
  }, [counts, indices, list, rows, selected, selectedIndex])

  useLayoutEffect(() => {
    const previous = anchor.current
    const element = list.current
    anchor.current = null

    if (!previous || !element) return

    const index = indices.get(previous.id)

    if (index === undefined) return

    element.scrollTop = index * COMMIT_ROW_HEIGHT - previous.top

    if (!previous.focus) return

    const frame = requestAnimationFrame(() => {
      element
        .querySelector<HTMLElement>(
          `[data-commit-index="${index}"] [data-history-entry]`,
        )
        ?.focus({ preventScroll: true })
    })

    return () => cancelAnimationFrame(frame)
  }, [indices, list])

  const toggleRun = useCallback((id: string) => {
    remember(id)
    setExceptions((previous) => {
      const next = new Set(previous)

      if (!next.delete(id)) next.add(id)

      return next
    })
  }, [remember])

  const toggleAll = () => {
    const next = counts.size === 0
    remember()
    setCollapse(next)
    setExceptions(new Set())
    usePreferencesStore.getState().save(key, next ? 1 : 0)
  }

  return { rows, runs, counts, indices, selectedIndex, toggleRun, toggleAll }
}
