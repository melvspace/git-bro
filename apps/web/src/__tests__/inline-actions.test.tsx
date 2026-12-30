import type { RepositorySnapshot } from '@git3/contracts'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Trash2 } from 'lucide-react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ContextMenuHost } from '../components/ui/ContextMenuHost'
import { ChangePane } from '../features/changes/ChangePane'
import { openContextMenu, useMenuStore } from '../state/menu-store'

const repo: RepositorySnapshot = {
  root: '/example',
  head: '0123456789',
  branch: 'main',
  currentRef: 'refs/heads/main',
  remotes: ['origin', 'upstream'],
  tracking: { 'refs/heads/main': { remote: 'origin', branch: 'main' } },
  upstream: 'origin/main',
  upstreamGone: false,
  operation: null,
  canIntegrate: true,
  firstPage: { commits: [], next: null },
  historyTips: ['0123456789'],
  refs: { 'refs/heads/main': '0123456789', 'refs/tags/v1': '1234' },
  ahead: 1,
  behind: 0,
  stashes: {},
  worktrees: [],
  tree: { staged: [], unstaged: [], count: 0, hasConflicts: false },
}

afterEach(() => {
  cleanup()
  useMenuStore.getState().close()
  vi.restoreAllMocks()
})

describe('Actions at the point of selection', () => {
  it('requires an explicit destructive choice in the same menu and handles keyboard dismissal', () => {
    const remove = vi.fn()
    openContextMenu({
      x: 50,
      y: 30,
      actions: [
        { label: 'Unavailable', icon: Trash2, enabled: false, onSelect: vi.fn() },
        { label: 'Delete…', icon: Trash2, onSelect: remove, confirmLabel: 'Delete branch' },
      ],
    })

    render(<ContextMenuHost />)
    const menu = screen.getByRole('menu')
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    const trigger = screen.getByRole('menuitem', { name: 'Delete…' })

    expect(document.activeElement).toBe(trigger)
    fireEvent.click(trigger)
    expect(remove).not.toHaveBeenCalled()
    expect(screen.getByRole('menu')).toBe(menu)
    expect(document.activeElement).toBe(
      screen.getByRole('menuitem', { name: 'Cancel' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete branch' }))
    expect(remove).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('moves a range from the row button or Space without touching unselected paths', () => {
    const files = ['a.ts', 'b.ts', 'c.ts'].map((path) => ({
      path,
      staged: false,
      status: 'M',
    }))
    const onMove = vi.fn()

    render(
      <ChangePane
        repoRoot={repo.root}
        tree={{ ...repo.tree, count: files.length, unstaged: files }}
        files={files}
        staged={false}
        filtered={false}
        onView={vi.fn()}
        onMove={onMove}
      />,
    )

    fireEvent.click(screen.getByText('a.ts'), { ctrlKey: true })
    fireEvent.click(screen.getByText('b.ts'), { shiftKey: true })
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Stage 2 selected files' })[1]!,
    )
    expect(onMove).toHaveBeenCalledWith(files.slice(0, 2))

    const first = screen.getByRole('button', { name: 'a.ts' })
    fireEvent.keyDown(first, { key: ' ' })
    fireEvent.keyDown(first, { key: ' ', repeat: true })
    expect(onMove).toHaveBeenCalledTimes(2)
    expect(onMove).toHaveBeenLastCalledWith(files.slice(0, 2))
  })
})
