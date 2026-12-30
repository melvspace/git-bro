import { layoutGraph, type Commit } from '@git3/contracts'
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { findLaneRuns, projectHistory } from '../features/history/lane-runs'
import { useLaneFolding } from '../features/history/useLaneFolding'
import { usePreferencesStore } from '../state/preferences-store'

function commit(id: string, ...parents: string[]): Commit {
  return { id, parents, date: '2026-12-30', subject: id, author: 'Ava' }
}

const chain = Array.from({ length: 14 }, (_, i) =>
  i === 13 ? commit('13') : commit(String(i), String(i + 1)),
)
const history = layoutGraph(chain)
const labels = new Map([['6', ['refs/tags/release']]])
const runs = findLaneRuns(
  history,
  labels,
  '0',
)

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Collapsing commit lanes', () => {
  it('keeps tips, tags and roots visible and maps hidden commits to their circle', () => {
    const view = projectHistory(
      history,
      runs,
      true,
      new Set(),
    )

    const visible = view.rows.map((row) => row.commit.id)
    expect(visible).toEqual(['0', '1', '6', '7', '13'])
    expect([...view.counts]).toEqual([['1', 5], ['7', 6]])
    expect(view.indices.get('5')).toBe(1)
    expect(view.indices.get('6')).toBe(2)
    expect(view.indices.get('10')).toBe(3)
    expect(history).toHaveLength(14)
  })

  it('follows interleaved parents and makes separate runs around junctions', () => {
    const merge = commit(
      'merge',
      'a0',
      'b0',
    )
    const commits = [merge]

    for (let i = 0; i < 5; i++) {
      for (const prefix of ['a', 'b']) {
        const parent = i === 4 ? 'join' : prefix + (i + 1)
        commits.push(commit(prefix + i, parent))
      }
    }

    commits.push(commit('join', '1'))
    const rows = layoutGraph([...commits, ...chain.slice(1)])
    const groups = findLaneRuns(
      rows,
      new Map(),
      'merge',
    )
    const view = projectHistory(
      rows,
      groups,
      true,
      new Set(),
    )

    expect(view.rows.map((row) => row.commit.id)).toEqual([
      'merge', 'a0', 'b0', 'join', '1', '13',
    ])
    expect([...view.counts]).toEqual([['a0', 5], ['b0', 5], ['1', 12]])
    expect(groups.get('a4')!.first.id).toBe('a0')
    expect(groups.get('b4')!.first.id).toBe('b0')
    expect(groups.get('join')).toBeUndefined()
    expect(view.rows[3]!.hasBends).toBe(true)
  })

  it('leaves short stretches and a detached HEAD visible', () => {
    const groups = findLaneRuns(
      history,
      labels,
      '9',
    )

    expect(groups.has('9')).toBe(false)
    expect([...groups.keys()]).toEqual(['1', '2', '3', '4', '5'])
  })

  it('extends an open run across page boundaries and preserves individual exceptions', () => {
    const first = layoutGraph(chain.slice(0, 7))
    const rest = layoutGraph(chain.slice(7), first.at(-1)!.after)
    const all = [...first, ...rest]
    const joined = findLaneRuns(
      all,
      new Map(),
      '0',
    )

    expect(joined.get('1')?.count).toBe(12)
    expect(joined.get('12')?.first.id).toBe('1')

    const partial = projectHistory(
      history,
      runs,
      true,
      new Set(['1']),
    )
    const manual = projectHistory(
      history,
      runs,
      false,
      new Set(['7']),
    )

    expect(partial.rows).toEqual(manual.rows)
    expect([...manual.counts]).toEqual([['7', 6]])
    expect(manual.indices.get('5')).toBe(5)
  })

  it('anchors the selection, respects search and remembers the repository preference', () => {
    vi.spyOn(api, 'savePreference').mockResolvedValue({})
    usePreferencesStore.setState({ loaded: true, values: {} })
    const element = document.createElement('div')
    Object.defineProperty(
      element,
      'clientHeight',
      { value: 140 },
    )
    element.scrollTop = 9 * 28
    const list = { current: element }
    const props = { history, labels, list, selected: '10', head: '0' }
    const { result, rerender } = renderHook(
      (options) => useLaneFolding({ ...props, ...options }),
      { initialProps: { root: '/repo', filtering: false } },
    )

    act(() => result.current.toggleAll())
    expect(result.current.selectedIndex).toBe(3)
    expect(element.scrollTop).toBe(2 * 28)
    expect(api.savePreference).toHaveBeenCalledWith('collapseLanes:/repo', 1)

    rerender({ root: '/repo', filtering: true })
    expect(result.current.rows).toHaveLength(14)
    expect(result.current.counts.size).toBe(0)
    rerender({ root: '/repo', filtering: false })
    expect(result.current.rows).toHaveLength(5)
    act(() => result.current.toggleRun('7'))
    expect(result.current.selectedIndex).toBe(6)
    expect(element.scrollTop).toBe(5 * 28)

    const restored = renderHook(() => useLaneFolding({
      ...props,
      root: '/repo',
      filtering: false,
    }))
    expect(restored.result.current.counts.size).toBe(2)
  })
})
