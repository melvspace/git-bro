import type { RepositorySnapshot } from '@git3/contracts'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { ReferencePanel } from '../features/refs/ReferencePanel'
import { readWeights } from '../features/refs/section-layout'
import { usePreferencesStore } from '../state/preferences-store'
import { makeSnapshot } from './repository-fixture'

let height = 620

beforeEach(() => {
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  height = 620
  vi.stubGlobal('ResizeObserver', Observer)
  vi.spyOn(
    Element.prototype,
    'clientHeight',
    'get',
  ).mockImplementation(function (this: HTMLElement) {
    return Number.parseFloat(this.style.height) || height
  })
  HTMLElement.prototype.scrollTo = function (
    this: HTMLElement,
    { top = 0 }: ScrollToOptions,
  ) {
    this.scrollTop = top
  } as typeof HTMLElement.prototype.scrollTo
  vi.spyOn(api, 'savePreference').mockResolvedValue({})
  usePreferencesStore.setState({ loaded: true, values: {} })
})

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function fixture(): RepositorySnapshot {
  const snapshot = makeSnapshot('/repo', [
    { path: '/repo', label: 'main' },
    { path: '/linked', label: 'other' },
  ])
  const refs: Record<string, string> = {}

  for (let i = 0; i < 300; i++) {
    refs[`refs/heads/topic-${i}`] = '11111111'
    refs[`refs/remotes/origin/remote-${i}`] = '11111111'
    refs[`refs/tags/release-${i}`] = '11111111'
  }

  refs['refs/heads/main'] = '11111111'

  return {
    ...snapshot,
    refs,
    remotes: ['origin'],
    stashes: { 'stash@{0}': 'Local edits' },
  }
}

function panel(repo = fixture()) {
  return (
    <ReferencePanel
      repo={repo}
      changesSelected
      onChanges={vi.fn()}
      onRef={vi.fn()}
      onBranch={vi.fn()}
      onCompare={vi.fn()}
      onWorktree={vi.fn()}
      onMenu={vi.fn()}
      onStash={vi.fn()}
      onViewStash={vi.fn()}
      onDrop={vi.fn()}
      onPublish={vi.fn()}
    />
  )
}

const header = (name: string) => screen.getByRole('button', { name })
const body = (name: string) => screen.getByRole('region', { name })
const splitter = () =>
  screen.getByRole('separator', { name: 'Resize Local branches' })

const savedFolders = () =>
  usePreferencesStore.getState().getStrings('folders:/repo')

describe('Reference sections', () => {
  it('keeps the empty state when the repository has no references', () => {
    render(panel(makeSnapshot('/empty')))
    expect(screen.getByText('No branches or tags yet')).toBeTruthy()
    expect(screen.queryByRole('separator')).toBeNull()
  })

  it('keeps headers independent and restores scroll after collapsing and searching', () => {
    render(panel())
    const local = body('Local branches')
    const tags = body('Tags')
    const offset = local.scrollTop
    expect(offset).toBeGreaterThan(0)
    expect(tags.contains(header('Tags'))).toBe(false)
    expect(tags.querySelectorAll('button').length).toBeLessThan(80)

    tags.scrollTop = 540
    fireEvent.scroll(tags)
    expect(local.scrollTop).toBe(offset)
    expect(body('Remotes').scrollTop).toBe(0)
    fireEvent.click(header('Tags'))
    expect(screen.queryByRole('region', { name: 'Tags' })).toBeNull()
    fireEvent.click(header('Tags'))
    expect(body('Tags').scrollTop).toBe(540)

    const folders = savedFolders()
    const input = screen.getByRole('textbox', { name: 'Filter refs' })
    fireEvent.change(input, { target: { value: 'release-299' } })
    expect(within(body('Tags')).getByText('release-299')).toBeTruthy()
    expect(body('Tags').scrollTop).toBe(0)
    fireEvent.click(header('Tags'))
    expect(header('Tags').getAttribute('aria-expanded')).toBe('false')
    fireEvent.change(input, { target: { value: 'no matches here' } })
    expect(screen.getByText('No matching refs')).toBeTruthy()
    fireEvent.click(screen.getByTitle('Clear ref filter'))
    expect(body('Tags').scrollTop).toBe(540)
    expect(savedFolders()).toEqual(folders)
  })

  it('resizes only flexible lists and restores per-repository splits until reset', () => {
    const { unmount } = render(panel())
    const local = body('Local branches')
    const initial = local.clientHeight
    const tags = body('Tags').clientHeight
    const handle = splitter()
    fireEvent.pointerDown(handle, { button: 0, clientY: 100 })
    fireEvent.pointerMove(window, { clientY: 116 })
    fireEvent.pointerMove(window, { clientY: 125 })
    fireEvent.pointerUp(window)
    expect(local.clientHeight).toBe(initial + 25)
    expect(body('Tags').clientHeight).toBe(tags - 25)
    expect(body('Remotes').clientHeight).toBe(27)
    expect(body('Stashes').clientHeight).toBe(27)
    expect(body('Worktrees').clientHeight).toBe(88)
    unmount()

    render(panel())
    expect(body('Local branches').clientHeight).toBe(initial + 25)
    fireEvent.keyDown(splitter(), { key: 'ArrowUp' })
    expect(body('Local branches').clientHeight).toBe(initial + 15)

    const saved = usePreferencesStore.getState().getStrings('refSizes:/repo')
    const filter = screen.getByRole('textbox', { name: 'Filter refs' })
    fireEvent.change(filter, { target: { value: '0' } })
    fireEvent.keyDown(splitter(), { key: 'ArrowDown' })
    fireEvent.click(screen.getByTitle('Clear ref filter'))
    const restored = usePreferencesStore.getState().getStrings('refSizes:/repo')
    expect(restored).toEqual(saved)
    expect(body('Local branches').clientHeight).toBe(initial + 15)

    fireEvent.doubleClick(splitter())
    expect(body('Local branches').clientHeight).toBe(initial)
    expect(usePreferencesStore.getState().getStrings('refSizes:/repo')).toEqual([])
  })

  it('switches the open section in short windows without saving automatic collapses', () => {
    height = 175
    render(panel())
    expect(screen.getAllByRole('region')).toHaveLength(1)
    expect(body('Local branches').clientHeight).toBeGreaterThanOrEqual(27)

    for (const name of ['Worktrees', 'Local branches', 'Remotes', 'Tags', 'Stashes']) {
      expect(header(name)).toBeTruthy()
    }

    fireEvent.click(header('Tags'))
    expect(body('Tags').clientHeight).toBeGreaterThanOrEqual(27)
    expect(header('Local branches').getAttribute('aria-expanded')).toBe('false')
    expect(savedFolders()).toContain('refs/heads')
    expect(screen.queryByRole('separator')).toBeNull()
  })

  it('rejects invalid weights and ignores saved entries for unknown groups', () => {
    const weights = readWeights([
      'worktrees', '0',
      'refs/heads', '1.5',
      'refs/tags', 'Infinity',
      'unknown', '1',
      'stash', '-1',
      'refs/remotes',
    ])

    expect([...weights]).toEqual([['refs/heads', 1.5]])
  })
})
