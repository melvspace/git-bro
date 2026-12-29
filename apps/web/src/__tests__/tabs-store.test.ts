import type { RepositorySnapshot } from '@git3/contracts'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePreferencesStore } from '../state/preferences-store'
import { computeTabLabels, useTabsStore } from '../state/tabs-store'

function makeSnapshot(
  root: string,
  worktrees: Array<{ path: string; label: string }>,
): RepositorySnapshot {
  return {
    root,
    branch: 'main',
    currentRef: 'refs/heads/main',
    head: '11111111',
    firstPage: { commits: [], next: null },
    historyTips: [],
    refs: {},
    stashes: {},
    tree: { staged: [], unstaged: [], hasConflicts: false, count: 0 },
    operation: null,
    upstream: null,
    tracking: {},
    ahead: 0,
    behind: 0,
    upstreamGone: false,
    remotes: [],
    worktrees: worktrees.map((w) => ({
      path: w.path,
      head: '11111111',
      ref: `refs/heads/${w.label}`,
      locked: false,
      prunable: false,
      label: w.label,
    })),
    canIntegrate: true,
  }
}

describe('Tabs store & worktree labels', () => {
  beforeEach(() => {
    usePreferencesStore.setState({ loaded: true, values: {}, save: vi.fn() })
    useTabsStore.setState({ paths: [], active: null, recent: [], snapshots: {} })
  })

  it('reorders tabs, wraps adjacent navigation, closes active tab cleanly, and caps recent list', () => {
    const store = useTabsStore.getState()
    store.hydrate(['/b', '/a', '/b', '/c', '/a'], ['/old'])

    expect(useTabsStore.getState().paths).toEqual(['/a', '/b', '/c'])
    expect(useTabsStore.getState().active).toBe('/b')

    store.move(2, 0)
    expect(useTabsStore.getState().paths).toEqual(['/c', '/a', '/b'])

    store.selectAdjacent(1)
    expect(useTabsStore.getState().active).toBe('/c')
    store.selectAdjacent(-1)
    expect(useTabsStore.getState().active).toBe('/b')

    store.close('/b')
    expect(useTabsStore.getState().paths).toEqual(['/c', '/a'])
    expect(useTabsStore.getState().active).toBe('/a')

    for (let i = 0; i < 15; i++) {
      useTabsStore.getState().recordRecent(`/repo-${i}`)
    }
    expect(useTabsStore.getState().recent).toHaveLength(12)
    expect(useTabsStore.getState().recent[0]).toBe('/repo-14')
  })

  it('computes worktree sibling labels giving active snapshot freshest priority', () => {
    const snapA = makeSnapshot('/repo', [
      { path: '/repo', label: 'main' },
      { path: '/repo-wt', label: 'stale-branch' },
    ])
    const snapWt = makeSnapshot('/repo-wt', [
      { path: '/repo', label: 'main' },
      { path: '/repo-wt', label: 'fresh-branch' },
    ])

    const labels = computeTabLabels(['/repo', '/repo-wt'], '/repo-wt', {
      '/repo': snapA,
      '/repo-wt': snapWt,
    })
    expect(labels['/repo-wt']).toBe('fresh-branch')
  })
})
