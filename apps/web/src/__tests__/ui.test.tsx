import {
  Patch,
  parseConflictDocument,
  type ConflictSession,
  type RepositorySnapshot,
  type RevisionAction,
} from '@git3/contracts'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { ConflictPane } from '../features/conflict/ConflictPane'
import { ComparisonPanel } from '../features/details/ComparisonPanel'
import { DiffPane } from '../features/diff/DiffPane'
import { findChangedIndexForLine, mapRangeToPatchIndices } from '../features/diff/patch-selection'
import { HomeView } from '../features/shell/HomeView'
import { WorkspacePanels } from '../features/workspace/WorkspacePanels'
import { WorkspaceToolbar } from '../features/workspace/WorkspaceToolbar'
import { useMenuStore } from '../state/menu-store'

let mockWidth = 800

class ConfigurableResizeObserver {
  private cb: ResizeObserverCallback
  constructor(cb: ResizeObserverCallback) {
    this.cb = cb
  }
  observe(target: Element) {
    this.cb(
      [{ target, contentRect: { width: mockWidth, height: 500 } as DOMRectReadOnly } as ResizeObserverEntry],
      this as unknown as ResizeObserver,
    )
  }
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  mockWidth = 800
  globalThis.ResizeObserver = ConfigurableResizeObserver as unknown as typeof ResizeObserver
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('GIT3 UI components', () => {
  it('renders GIT3 branding and recent repositories on HomeView', () => {
    const onOpenRecent = vi.fn()
    const onRemoveRecent = vi.fn()

    render(
      <HomeView
        recent={['/code/alpha', '/code/beta']}
        onOpen={vi.fn()}
        onClone={vi.fn()}
        onOpenRecent={onOpenRecent}
        onRemoveRecent={onRemoveRecent}
      />,
    )

    expect(screen.getByText('GIT3')).toBeTruthy()
    const recentBtn = screen.getByRole('button', { name: /^alpha/ })
    expect(recentBtn.tagName).toBe('BUTTON')
    fireEvent.click(recentBtn)
    expect(onOpenRecent).toHaveBeenCalledWith('/code/alpha')

    fireEvent.click(
      screen.getByRole('button', { name: 'Remove alpha from recents' }),
    )
    expect(onRemoveRecent).toHaveBeenCalledWith('/code/alpha')
    expect(onOpenRecent).toHaveBeenCalledTimes(1)
  })

  it('supports inline partial hunk/line selection and adapts layout to DiffPane container width', () => {
    const diff = [
      'diff --git a/demo.ts b/demo.ts',
      'index 111..222 100644',
      '--- a/demo.ts',
      '+++ b/demo.ts',
      '@@ -1,3 +1,4 @@',
      ' const a = 1',
      '-const b = 2',
      '+const b = 20',
      '+const c = 30',
      ' const d = 4',
      '',
    ].join('\n')

    // Verify @pierre/diffs selection-to-Patch index mapping
    const patch = new Patch(diff)
    expect(findChangedIndexForLine(patch, 2, 'deletions')).toBe(6)
    expect(findChangedIndexForLine(patch, 3, 'additions')).toBe(8)
    expect(
      Array.from(mapRangeToPatchIndices(patch, { start: 2, end: 3, side: 'additions', endSide: 'additions' })),
    ).toEqual([7, 8])

    const onApply = vi.fn()
    const onClose = vi.fn()

    render(
      <DiffPane
        path="demo.ts"
        diff={diff}
        change={{ path: 'demo.ts', status: 'M', staged: false }}
        onClose={onClose}
        onApply={onApply}
      />,
    )

    // Wide pane (>= 600px) shows Side by side toggle and inline Stage hunk directly inside @pierre/diffs
    expect(screen.getByText('Side by side')).toBeTruthy()
    expect(screen.getByText('Stage file')).toBeTruthy()
    expect(screen.getByText(/or stage a hunk inline/)).toBeTruthy()

    // Inline hunk action button rendered inside @pierre/diffs stages the hunk directly
    fireEvent.click(screen.getByText('Stage hunk'))
    expect(onApply).toHaveBeenCalledWith([6, 7, 8])

    fireEvent.click(screen.getByText('Graph'))
    expect(onClose).toHaveBeenCalledTimes(1)

    // Staged file uses matching unstage footer helper copy and custom back label
    cleanup()
    render(
      <DiffPane
        path="demo.ts"
        diff={diff}
        change={{ path: 'demo.ts', status: 'M', staged: true }}
        backLabel="Changes"
        onClose={vi.fn()}
        onApply={vi.fn()}
      />,
    )
    expect(screen.getByText(/or unstage a hunk inline/)).toBeTruthy()
    expect(screen.getByText('Changes')).toBeTruthy()

    // Narrow pane (< 600px) hides Side by side toggle even if window is wide
    cleanup()
    mockWidth = 480
    render(<DiffPane path="demo.ts" diff={diff} onClose={vi.fn()} onApply={vi.fn()} />)
    expect(screen.queryByText('Side by side')).toBeNull()
  })

  it('resolves conflicts inline in ConflictPane and closes on Escape', () => {
    const raw = 'top\n<<<<<<< HEAD\nmine\n=======\ntheirs\n>>>>>>> feat\nbottom\n'
    const doc = parseConflictDocument(raw)
    const session: ConflictSession = {
      path: 'conflict.txt',
      text: doc.text,
      blocks: [...doc.blocks],
      entries: '100644',
      originalHash: 'abc',
    }

    const onSave = vi.fn()
    const onClose = vi.fn()
    render(<ConflictPane session={session} onClose={onClose} onSave={onSave} />)

    expect(screen.getByText(/Conflict 1 of 1/)).toBeTruthy()
    const saveBtn = screen.getByText('Save and stage') as HTMLButtonElement
    expect(saveBtn.disabled).toBe(true)

    fireEvent.click(screen.getByText('Keep both'))
    expect(screen.getByText('Result preview')).toBeTruthy()
    expect(saveBtn.disabled).toBe(false)

    fireEvent.click(saveBtn)
    expect(onSave).toHaveBeenCalledWith(['both'])

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('only closes the active viewer and ignores Escape behind a menu', () => {
    const active = vi.fn()
    const background = vi.fn()

    render(
      <>
        <div inert>
          <DiffPane path="background.ts" diff="" onClose={background} onApply={vi.fn()} />
        </div>
        <DiffPane path="active.ts" diff="" onClose={active} onApply={vi.fn()} />
      </>,
    )

    useMenuStore.getState().open({ x: 0, y: 0, width: 200, actions: [] })
    fireEvent.keyDown(window, { key: 'Escape' })
    useMenuStore.getState().close()
    expect(active).not.toHaveBeenCalled()

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(active).toHaveBeenCalledOnce()
    expect(background).not.toHaveBeenCalled()
  })

  it('shows a binary summary and navigates to the next filtered file', () => {
    const diff = [
      'diff --git a/logo.png b/logo.png',
      'new file mode 100644',
      'index 0000000..2aa9ff5',
      'Binary files /dev/null and b/logo.png differ',
      '',
    ].join('\n')
    const next = vi.fn()
    const stageNext = vi.fn()

    render(
      <DiffPane
        path="logo.png"
        diff={diff}
        change={{ path: 'logo.png', staged: false, status: '?' }}
        navigation={{ index: 0, count: 2, next, stageNext }}
        onClose={vi.fn()}
        onApply={vi.fn()}
      />,
    )

    expect(screen.getByText('Binary file')).toBeTruthy()
    expect(screen.queryByText('Side by side')).toBeNull()
    fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true })
    expect(next).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByText('Stage & next'))
    expect(stageNext).toHaveBeenCalledOnce()
  })

  it('accepts keyboard choices and preserves earlier choices on Shift-click', () => {
    const block = '<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> topic\n'
    const document = parseConflictDocument(block.repeat(3))
    const onSave = vi.fn()

    render(
      <ConflictPane
        session={{
          path: 'notes.txt',
          text: document.text,
          blocks: document.blocks,
          originalHash: 'first',
          entries: 'entry',
        }}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    )

    const editor = screen.getByRole('region', { name: 'Conflict editor' })
    fireEvent.keyDown(editor, { key: '1' })
    fireEvent.click(screen.getByText('Keep incoming'), { shiftKey: true })
    expect(screen.getByText('Result preview')).toBeTruthy()
    expect(onSave).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('Save and stage'))
    expect(onSave).toHaveBeenCalledWith(['current', 'incoming', 'incoming'])
  })

  it('renders inline ComparisonPanel and allows inspecting multiple files without closing', async () => {
    vi.spyOn(api, 'compareStats').mockResolvedValue([
      { path: 'src/a.ts', added: 5, removed: 1 },
      { path: 'src/b.ts', added: 2, removed: 0 },
    ])

    const action: RevisionAction = {
      kind: 'compare',
      source: {
        ref: 'refs/heads/feat',
        id: 'bbbb2222bbbb',
        merge: false,
        label: 'feat',
        local: true,
        remote: false,
        tag: false,
        current: false,
      },
      target: {
        ref: 'refs/heads/main',
        id: 'aaaa1111aaaa',
        merge: false,
        label: 'main',
        local: true,
        remote: false,
        tag: false,
        current: true,
      },
      title: 'Compare main with feat',
      description: 'Review files',
      checkout: null,
      command: [],
      switches: false,
    }

    const onViewFile = vi.fn()
    const onClose = vi.fn()

    render(
      <ComparisonPanel
        repoRoot="/repo"
        action={action}
        onClose={onClose}
        onViewFile={onViewFile}
      />,
    )

    await waitFor(() => expect(screen.getByText('a.ts')).toBeTruthy())
    fireEvent.click(screen.getByText('a.ts'))
    fireEvent.click(screen.getByText('b.ts'))

    expect(onViewFile).toHaveBeenNthCalledWith(1, 'src/a.ts')
    expect(onViewFile).toHaveBeenNthCalledWith(2, 'src/b.ts')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('tracks mutually exclusive active states and working-tree badge in narrow WorkspaceToolbar', () => {
    const repo = {
      root: '/repo',
      name: 'repo',
      branch: 'main',
      head: 'aaaa',
      currentRef: 'refs/heads/main',
      upstream: 'origin/main',
      upstreamGone: false,
      ahead: 1,
      behind: 0,
      operation: null,
      remotes: ['origin'],
      refs: { 'refs/heads/main': 'aaaa' },
      tags: {},
      annotatedTags: [],
      upstreams: {},
      commits: [],
      stashes: [],
      worktrees: [],
      tree: {
        staged: [{ path: 'a.ts', status: 'M', staged: true }],
        unstaged: [
          { path: 'b.ts', status: 'M', staged: false },
          { path: 'c.ts', status: 'U', staged: false },
        ],
        count: 3,
        hasConflicts: true,
      },
    } as unknown as RepositorySnapshot

    const onToggleDetails = vi.fn()
    const onShowGraph = vi.fn()
    const onShowChanges = vi.fn()

    const { rerender } = render(
      <WorkspaceToolbar
        repo={repo}
        width={620}
        refsOpen={false}
        changesSelected={true}
        detailsKind="changes"
        centerOpen={false}
        showDetails={true}
        onToggleRefs={vi.fn()}
        onFetch={vi.fn()}
        onPull={vi.fn()}
        onPush={vi.fn()}
        onNewBranch={vi.fn()}
        onNewTag={vi.fn()}
        onStash={vi.fn()}
        onShowGraph={onShowGraph}
        onShowChanges={onShowChanges}
        onRefresh={vi.fn()}
        onToggleDetails={onToggleDetails}
      />,
    )

    const graphBtn = screen.getByTitle('Show graph')
    const changesBtn = screen.getByTitle('Changes (3)')
    expect(graphBtn.getAttribute('aria-pressed')).toBe('false')
    expect(changesBtn.getAttribute('aria-pressed')).toBe('true')
    expect(changesBtn.textContent).toContain('3')

    fireEvent.click(graphBtn)
    expect(onShowGraph).toHaveBeenCalledTimes(1)

    rerender(
      <WorkspaceToolbar
        repo={repo}
        width={620}
        refsOpen={false}
        changesSelected={true}
        detailsKind="changes"
        centerOpen={false}
        showDetails={false}
        onToggleRefs={vi.fn()}
        onFetch={vi.fn()}
        onPull={vi.fn()}
        onPush={vi.fn()}
        onNewBranch={vi.fn()}
        onNewTag={vi.fn()}
        onStash={vi.fn()}
        onShowGraph={onShowGraph}
        onShowChanges={onShowChanges}
        onRefresh={vi.fn()}
        onToggleDetails={onToggleDetails}
      />,
    )

    expect(screen.getByTitle('Show graph').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTitle('Changes (3)').getAttribute('aria-pressed')).toBe('false')

    // When a diff is open in narrow mode from a branch comparison, Graph is not falsely active
    // and Show comparison restores the comparison list without resetting rightMode.
    rerender(
      <WorkspaceToolbar
        repo={repo}
        width={620}
        refsOpen={false}
        changesSelected={false}
        detailsKind="compare"
        centerOpen={true}
        showDetails={false}
        onToggleRefs={vi.fn()}
        onFetch={vi.fn()}
        onPull={vi.fn()}
        onPush={vi.fn()}
        onNewBranch={vi.fn()}
        onNewTag={vi.fn()}
        onStash={vi.fn()}
        onShowGraph={onShowGraph}
        onShowChanges={onShowChanges}
        onRefresh={vi.fn()}
        onToggleDetails={onToggleDetails}
      />,
    )

    expect(screen.getByTitle('Show graph').getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByTitle('Changes (3)').getAttribute('aria-pressed')).toBe('false')
    const compareBtn = screen.getByTitle('Show comparison')
    expect(compareBtn.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(compareBtn)
    expect(onToggleDetails).toHaveBeenCalledTimes(1)
  })

  it('dismisses compact Refs overlay drawer on Escape in WorkspacePanels', () => {
    mockWidth = 820
    const onDismissOverlay = vi.fn()
    render(
      <WorkspacePanels
        references={<div>Refs Drawer</div>}
        graph={<div>Graph Pane</div>}
        details={<div>Details Pane</div>}
        showRefs={true}
        showDetails={true}
        overlay={true}
        onDismissOverlay={onDismissOverlay}
      />,
    )

    expect(screen.getByText('Refs Drawer')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onDismissOverlay).toHaveBeenCalledTimes(1)
  })
})
