import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SplitHandle } from '../components/ui/SplitHandle'
import { ChangePanes } from '../features/changes/ChangePanes'
import { WorkspacePanels } from '../features/workspace/WorkspacePanels'
import { usePreferencesStore } from '../state/preferences-store'

class StubResizeObserver {
  private callback: ResizeObserverCallback
  constructor(cb: ResizeObserverCallback) {
    this.callback = cb
  }
  observe(target: Element) {
    this.callback(
      [
        {
          target,
          contentRect: { width: 1200, height: 600 } as DOMRectReadOnly,
        } as ResizeObserverEntry,
      ],
      this as unknown as ResizeObserver,
    )
  }
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  globalThis.ResizeObserver = StubResizeObserver as unknown as typeof ResizeObserver
  usePreferencesStore.setState({ loaded: true, values: {} })
  vi.spyOn(usePreferencesStore.getState(), 'save')
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Splitter dragging and persistence', () => {
  it('keeps the original grab point beyond either bound and releases on cancellation', () => {
    const onDrag = vi.fn()
    const onEnd = vi.fn()
    render(
      <SplitHandle
        axis="horizontal"
        min={100}
        max={300}
        offset={200}
        onDrag={onDrag}
        onEnd={onEnd}
      />,
    )
    const handle = screen.getByRole('separator')
    fireEvent.pointerDown(handle, { button: 0, clientX: 203 })
    expect(handle.dataset.dragging).toBe('true')

    for (const clientX of [30, 70, 203, 360, 323, 203]) {
      fireEvent.pointerMove(window, { clientX })
    }

    const deltas = onDrag.mock.calls.map(([delta]) => delta)
    expect(deltas).toEqual([-100, 100, 100, -100])
    fireEvent.pointerCancel(window)
    fireEvent.pointerMove(window, { clientX: 254 })
    expect(onDrag).toHaveBeenCalledTimes(4)
    expect(onEnd).toHaveBeenCalledOnce()
    expect(handle.dataset.dragging).toBeUndefined()
  })

  it('maps CSS zoom to local drag deltas', () => {
    const onDrag = vi.fn()
    render(<SplitHandle axis="horizontal" offset={200} onDrag={onDrag} />)
    const handle = screen.getByRole('separator')
    Object.defineProperty(
      handle,
      'currentCSSZoom',
      { value: 1.5 },
    )

    fireEvent.pointerDown(handle, { button: 0, clientX: 300 })
    fireEvent.pointerMove(window, { clientX: 315 })
    fireEvent.pointerUp(window)
    expect(onDrag).toHaveBeenCalledWith(10)
  })

  it('resizes from the keyboard along the correct axis and resets on Enter', () => {
    const onDrag = vi.fn()
    const onEnd = vi.fn()
    const onReset = vi.fn()

    render(
      <SplitHandle
        axis="vertical"
        label="Resize files"
        offset={150}
        onDrag={onDrag}
        onEnd={onEnd}
        onReset={onReset}
      />,
    )

    const handle = screen.getByRole('separator', { name: 'Resize files' })
    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(onDrag).not.toHaveBeenCalled()
    fireEvent.keyDown(handle, { key: 'ArrowDown', shiftKey: true })
    expect(onDrag).toHaveBeenCalledWith(40)
    expect(onEnd).toHaveBeenCalledOnce()
    fireEvent.keyDown(handle, { key: 'Enter' })
    expect(onReset).toHaveBeenCalledOnce()
  })

  it('SplitHandle emits incremental deltas across multiple moves and fires latest onEnd', () => {
    const deltas: number[] = []
    let ended = false

    render(
      <SplitHandle
        axis="horizontal"
        offset={200}
        onDrag={(d) => deltas.push(d)}
        onEnd={() => {
          ended = true
        }}
      />,
    )

    const sep = screen.getByRole('separator')
    fireEvent.pointerDown(sep, { button: 0, clientX: 200, clientY: 10 })
    fireEvent.pointerMove(window, { clientX: 225, clientY: 10 })
    fireEvent.pointerMove(window, { clientX: 260, clientY: 10 })
    fireEvent.pointerUp(window)

    expect(deltas).toEqual([25, 35])
    expect(ended).toBe(true)
  })

  it('WorkspacePanels resizes left and right panes smoothly without stale closures and persists final widths', () => {
    const saveSpy = vi.fn()
    usePreferencesStore.setState({
      loaded: true,
      values: { refsWidth: 226, detailsWidth: 0 },
      save: saveSpy,
    })

    render(
      <WorkspacePanels
        references={<div>refs</div>}
        graph={<div>graph</div>}
        details={<div>details</div>}
        showRefs={true}
        showDetails={true}
        overlay={false}
        onDismissOverlay={vi.fn()}
      />,
    )

    const separators = screen.getAllByRole('separator')
    expect(separators).toHaveLength(2)

    // Drag left splitter +20 then +30 -> 226 + 50 = 276
    fireEvent.pointerDown(separators[0]!, { button: 0, clientX: 226 })
    fireEvent.pointerMove(window, { clientX: 246 })
    fireEvent.pointerMove(window, { clientX: 276 })
    fireEvent.pointerUp(window)
    expect(saveSpy).toHaveBeenCalledWith('refsWidth', 276)

    // Drag right splitter -20 then -40 (widening right pane from default 360 -> 420)
    fireEvent.pointerDown(separators[1]!, { button: 0, clientX: 840 })
    fireEvent.pointerMove(window, { clientX: 820 })
    fireEvent.pointerMove(window, { clientX: 780 })
    fireEvent.pointerUp(window)
    expect(saveSpy).toHaveBeenCalledWith('detailsWidth', 420)

    // Double-click resets both
    fireEvent.doubleClick(separators[0]!)
    expect(saveSpy).toHaveBeenCalledWith('refsWidth', 226)
    fireEvent.doubleClick(separators[1]!)
    expect(saveSpy).toHaveBeenCalledWith('detailsWidth', 0)
  })

  it('ChangePanes drags vertical unstaged/staged split and persists final ratio', () => {
    const saveSpy = vi.fn()
    usePreferencesStore.setState({
      loaded: true,
      values: { stageSplit: 50 },
      save: saveSpy,
    })

    render(
      <ChangePanes
        repoRoot="/repo"
        tree={{ staged: [], unstaged: [], hasConflicts: false, count: 0 }}
        onView={vi.fn()}
        onMove={vi.fn()}
      />,
    )

    const sep = screen.getByRole('separator')
    // Container height is 600 (usable 599), start 50% (~299.5), drag down +60 then +60 (+120 -> ~70%)
    fireEvent.pointerDown(sep, { button: 0, clientY: 300 })
    fireEvent.pointerMove(window, { clientY: 360 })
    fireEvent.pointerMove(window, { clientY: 420 })
    fireEvent.pointerUp(window)

    expect(saveSpy).toHaveBeenCalledWith('stageSplit', 70)
  })
})
