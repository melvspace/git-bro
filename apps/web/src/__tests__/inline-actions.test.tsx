import { refRevision, type RepositorySnapshot } from '@git3/contracts'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Trash2 } from 'lucide-react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ContextMenuHost } from '../components/ui/ContextMenuHost'
import { ChangePane } from '../features/changes/ChangePane'
import {
  WorkspaceActionBar,
  type WorkspaceAction,
} from '../features/workspace/WorkspaceActionBar'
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

function showAction(action: WorkspaceAction) {
  const handlers = {
    onClose: vi.fn(),
    onExecute: vi.fn(),
    onSwitch: vi.fn(),
    onWorktree: vi.fn(),
    onPush: vi.fn(),
  }

  render(<WorkspaceActionBar action={action} repo={repo} {...handlers} />)
  expect(screen.queryByRole('dialog')).toBeNull()

  return handlers
}

afterEach(() => {
  cleanup()
  useMenuStore.getState().close()
  vi.restoreAllMocks()
})

describe('Inline Git actions', () => {
  it('focuses the branch field, rejects duplicate and invalid names, and uses the selected start', () => {
    const { onExecute } = showAction({ kind: 'branch', start: 'refs/tags/v1' })
    const field = screen.getByRole('textbox', { name: 'Branch name' })
    const create = screen.getByRole('button', { name: 'Create and switch' })

    expect(document.activeElement).toBe(field)

    for (const value of ['main', 'bad name', 'topic..name', '-option']) {
      fireEvent.change(field, { target: { value } })
      expect(field.getAttribute('aria-invalid')).toBe('true')
      fireEvent.click(create)
    }

    expect(onExecute).not.toHaveBeenCalled()
    fireEvent.change(field, { target: { value: 'feature/next' } })
    fireEvent.submit(screen.getByRole('form'))
    expect(onExecute).toHaveBeenCalledWith(
      ['switch', '-c', 'feature/next', 'refs/tags/v1'],
    )
  })

  it('prefills the rename field and cancels without running Git', () => {
    const { onClose, onExecute } = showAction({ kind: 'rename', name: 'main' })
    const field = screen.getByRole<HTMLInputElement>('textbox')

    expect(field.value).toBe('main')
    expect(field.selectionEnd).toBe(4)
    fireEvent.keyDown(field, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
    expect(onExecute).not.toHaveBeenCalled()
  })

  it('accepts a stash with or without a description', () => {
    const { onExecute } = showAction({ kind: 'stash' })
    const submit = screen.getByRole('button', { name: 'Stash' })

    fireEvent.click(submit)
    expect(onExecute).toHaveBeenCalledWith(['stash', 'push', '-u'])

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Notes' } })
    fireEvent.click(submit)
    expect(onExecute).toHaveBeenLastCalledWith(
      ['stash', 'push', '-u', '-m', 'Notes'],
    )
  })

  it('updates the destination inline and only enables tracking on request', () => {
    const source = refRevision(repo, 'refs/heads/main')
    const { onPush } = showAction({ kind: 'push', source })
    const destination = screen.getByRole<HTMLInputElement>('textbox')
    const submit = screen.getByRole('button', { name: 'Push' })

    expect(destination.value).toBe('main')
    expect(screen.queryByRole('checkbox')).toBeNull()
    fireEvent.change(destination, { target: { value: 'bad:name' } })
    fireEvent.click(submit)
    expect(onPush).not.toHaveBeenCalled()

    fireEvent.change(
      screen.getByRole('combobox'),
      { target: { value: 'upstream' } },
    )
    fireEvent.change(destination, { target: { value: 'topic' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(submit)
    expect(onPush).toHaveBeenCalledWith({
      source,
      branch: 'topic',
      remote: 'upstream',
      track: true,
    })
  })

  it('switches to a tracking branch directly from the toolbar', () => {
    const { onSwitch } = showAction({
      kind: 'choose',
      branches: ['refs/heads/alpha', 'refs/heads/beta'],
    })

    fireEvent.click(screen.getByRole('button', { name: 'beta' }))
    expect(onSwitch).toHaveBeenCalledWith('refs/heads/beta')
  })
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
