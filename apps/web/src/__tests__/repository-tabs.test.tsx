import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { RepositoryTabs } from '../features/shell/RepositoryTabs'
import { useMenuStore } from '../state/menu-store'
import { usePreferencesStore } from '../state/preferences-store'
import { useTabsStore } from '../state/tabs-store'

beforeEach(() => {
  class Observer {
    observe() {}
    disconnect() {}
  }

  vi.stubGlobal('ResizeObserver', Observer)
  vi.spyOn(api, 'savePreference').mockResolvedValue({})
  usePreferencesStore.setState({
    values: {
      session: ['/linked', '/repo', '/other', '/linked', '/second'],
      worktreeTabs: ['/linked', '/repo', 'topic', '/second', '/repo', 'feature/docs'],
    },
  })
  useTabsStore.getState().hydrate()
})

afterEach(() => {
  cleanup()
  useMenuStore.getState().close()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const group = (verb: string) =>
  screen.getByRole('button', { name: `${verb} repo group` })

const close = (label: string) =>
  screen.getByRole('button', { name: `Close ${label}` })

describe('Repository tabs', () => {
  it('cycles hidden siblings and keeps them reachable from the overflow list', () => {
    render(<RepositoryTabs isMac={false} />)
    fireEvent.click(group('Collapse'))
    expect(group('Expand').getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('feature/docs')).toBeNull()
    expect(screen.getByText('topic')).toBeTruthy()

    act(() => useTabsStore.getState().selectAdjacent(1))
    expect(screen.getByText('feature/docs')).toBeTruthy()
    expect(screen.queryByText('topic')).toBeNull()
    fireEvent.click(screen.getByTitle('List open repositories'))
    const actions = useMenuStore.getState().menu!.actions
    expect(actions.map((action) => action.label)).toEqual([
      'repo', 'topic', 'feature/docs', 'other',
    ])

    act(() => actions[1]!.onSelect())
    expect(useTabsStore.getState().active).toBe('/linked')
    fireEvent.click(group('Expand'))
    fireEvent.click(close('topic'))
    expect(useTabsStore.getState().active).toBe('/second')
    expect(group('Collapse').textContent).toBe('2')
  })

  it('moves a collapsed family as a unit and opens its main worktree from the menu', () => {
    render(<RepositoryTabs isMac={false} />)
    fireEvent.click(group('Collapse'))
    const from = close('topic').parentElement!
    const to = close('other').parentElement!
    const dataTransfer = { setData: vi.fn() }
    fireEvent.dragStart(from, { dataTransfer })
    fireEvent.dragOver(to, { dataTransfer })
    fireEvent.drop(to, { dataTransfer })
    expect(useTabsStore.getState().paths).toEqual([
      '/other', '/repo', '/linked', '/second',
    ])

    fireEvent.contextMenu(from)
    const actions = useMenuStore.getState().menu!.actions
    const labels = actions.map((action) => action.label)
    expect(labels).toContain('Move group to start')
    const open = actions.find((action) => action.label === 'Open main worktree')!
    act(() => open.onSelect())
    expect(useTabsStore.getState().active).toBe('/repo')
    expect(useTabsStore.getState().collapsed.get('/repo')).toBe('/repo')
  })
})
