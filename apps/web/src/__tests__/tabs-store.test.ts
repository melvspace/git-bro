import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { usePreferencesStore } from '../state/preferences-store'
import { useTabsStore } from '../state/tabs-store'
import { makeSnapshot } from './repository-fixture'

describe('Tabs store & worktree labels', () => {
  beforeEach(() => {
    vi.spyOn(api, 'savePreference').mockResolvedValue({})
    usePreferencesStore.setState({ loaded: true, values: {} })
    useTabsStore.getState().hydrate()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('reorders tabs, wraps adjacent navigation, closes active tab cleanly, and caps recent list', () => {
    const store = useTabsStore.getState()
    usePreferencesStore.setState({
      values: { session: ['/b', '/a', '/b', '/c', '/a'], recent: ['/old'] },
    })
    store.hydrate()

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

    const store = useTabsStore.getState()
    store.select('/repo')
    store.select('/repo-wt')
    store.setSnapshot('/repo-wt', snapWt)
    store.setSnapshot('/repo', snapA)

    const { links } = useTabsStore.getState()
    expect(links.get('/repo-wt')?.label).toBe('fresh-branch')
  })

  it('ignores stale links and incomplete groups in a saved session', () => {
    usePreferencesStore.setState({
      values: {
        session: ['/missing', 'relative', '/keep', '/other', 'C:\\repo', ''],
        collapsedTabs: ['/keep', '/missing'],
        worktreeTabs: [
          '/missing', '/other', 'stale',
          '/keep', 'invalid', 'bad root',
          '/other', '/other', 'self',
          '/keep', '/other',
        ],
      },
    })
    useTabsStore.getState().hydrate()
    const { active, paths, links, collapsed } = useTabsStore.getState()

    expect(active).toBeNull()
    expect(paths).toEqual(['/keep', '/other', 'C:\\repo'])
    expect(links.size).toBe(0)
    expect(collapsed.size).toBe(0)
  })

  it('restores grouped worktrees and the visible representative without loading repositories', () => {
    usePreferencesStore.setState({
      values: { session: ['/c', '/b', '/other', '/a', '/c'] },
    })
    const store = useTabsStore.getState()
    store.hydrate()
    const snapshot = makeSnapshot('/a', [
      { path: '/a', label: 'main' },
      { path: '/b', label: 'topic' },
      { path: '/c', label: 'feature/docs' },
    ])
    store.setSnapshot('/a', snapshot)
    expect(useTabsStore.getState().paths).toEqual(['/a', '/b', '/c', '/other'])
    vi.mocked(api.savePreference).mockClear()
    store.setSnapshot('/a', snapshot)
    expect(api.savePreference).not.toHaveBeenCalled()

    store.move(2, 1)
    store.move(1, 3)
    store.toggleGroup('/a')
    store.hydrate()
    const restored = useTabsStore.getState()
    expect(restored.snapshots).toEqual({})
    expect(restored.paths).toEqual(['/other', '/a', '/c', '/b'])
    expect(restored.active).toBe('/c')
    expect(restored.collapsed.get('/a')).toBe('/c')
    expect(restored.links.get('/c')).toEqual({ root: '/a', label: 'feature/docs' })

    store.select('/other')
    store.hydrate()
    expect(useTabsStore.getState().collapsed.get('/a')).toBe('/c')
    store.selectAdjacent(1)
    expect(useTabsStore.getState().collapsed.get('/a')).toBe('/a')
    store.selectAdjacent(1)
    expect(useTabsStore.getState().collapsed.get('/a')).toBe('/c')

    store.close('/a')
    expect(useTabsStore.getState().active).toBe('/c')
    store.close('/c')
    expect(useTabsStore.getState().active).toBe('/b')
    expect(useTabsStore.getState().collapsed.size).toBe(0)
    store.select('/a')
    expect(useTabsStore.getState().paths).toEqual(['/other', '/a', '/b'])

    store.setSnapshot('/a', makeSnapshot('/a', [{ path: '/a', label: 'main' }]))
    expect(useTabsStore.getState().links.has('/b')).toBe(false)
    expect(usePreferencesStore.getState().getStrings('worktreeTabs')).toEqual([])
  })

  it('prefers a sibling when closing the last member before an unrelated tab', () => {
    const store = useTabsStore.getState()
    store.select('/repo')
    store.setSnapshot('/repo', makeSnapshot('/repo', [
      { path: '/repo', label: 'main' },
      { path: '/linked', label: 'topic' },
    ]))
    store.select('/other')
    store.select('/linked')
    expect(useTabsStore.getState().paths).toEqual(['/repo', '/linked', '/other'])
    store.close('/linked')
    expect(useTabsStore.getState().active).toBe('/repo')
  })
})
