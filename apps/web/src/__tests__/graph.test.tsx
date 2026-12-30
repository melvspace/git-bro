import {
  computeGraphGeometry,
  graphLaneCenter,
  layoutGraph,
  type Commit,
} from '@git3/contracts'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import {
  COMMIT_ROW_HEIGHT,
  createGraphViewport,
  CommitGraph,
} from '../features/history/CommitGraph'

function commit(id: string, parents: string[]): Commit {
  return { id, parents, subject: id, date: '2026-12-30', author: 'Ava' }
}

function outerRadius(marker: Element) {
  const circle = marker.querySelector('circle')!
  const stroke = Number(circle.getAttribute('stroke-width'))

  return Number(circle.getAttribute('r')) + stroke / 2
}

afterEach(cleanup)

describe('Commit graph edges', () => {
  const graph = computeGraphGeometry(
    12,
    500,
    { preferredWidth: 174, pixelRatio: 1.5 },
  )
  const rows = layoutGraph(
    [commit('tip', ['base']), commit('base', [])],
    Array(5).fill('base'),
  )
  const full = computeGraphGeometry(6, 500)

  it('fits the HEAD ring and merge markers inside compact rows', () => {
    const viewport = createGraphViewport(graph, 0)
    const { container } = render(
      <CommitGraph
        rows={[rows[0]!, { ...rows[1]!, merge: true }]}
        first={0}
        end={2}
        viewport={viewport}
        head="tip"
      />,
    )
    const svg = container.querySelector('svg')!
    const head = container.querySelector('[data-marker="tip"]')!
    const merge = container.querySelector('[data-marker="base"]')!
    const outer = outerRadius(head)

    expect(COMMIT_ROW_HEIGHT).toBe(28)
    expect(svg.getAttribute('height')).toBe(String(2 * COMMIT_ROW_HEIGHT))
    expect(outer).toBeLessThan(COMMIT_ROW_HEIGHT / 2 - 0.5 / graph.pixelRatio)
    expect(head.querySelector('text')?.getAttribute('font-size')).toBe('10')
    expect(head.querySelector('circle:last-of-type')?.getAttribute('r')).toBe('9.5')
    expect(merge.querySelector('text')).toBeNull()
    expect(merge.querySelector('circle')!.getAttribute('r')).toBe('5.2')
  })

  it('fades straight tracks and overlapping bends together behind the markers', () => {
    const viewport = createGraphViewport(graph, 0)
    const { container } = render(
      <CommitGraph rows={rows} first={0} end={2} viewport={viewport} head="tip" />,
    )
    const tracks = container.querySelector('svg > g')!

    expect(container.querySelector('path[d*="Q"]')).toBeTruthy()
    expect(viewport.trackMask).toContain('linear-gradient')
    expect(tracks).toBeInstanceOf(SVGElement)
    const { style } = tracks as SVGGElement

    expect(style.maskImage).toBe(viewport.trackMask)
    expect(style.maskOrigin).toBe('view-box')
    expect(tracks.querySelector('circle, text, [stroke-opacity]')).toBeNull()
    expect(tracks.querySelectorAll('path')).toHaveLength(6)
    expect(container.querySelectorAll('svg [data-marker]')).toHaveLength(2)
    expect(container.querySelectorAll('svg [style*="mask-image"]')).toHaveLength(1)
  })

  it('keeps the last track and its bend aligned with a newly pinned marker', () => {
    const narrow = computeGraphGeometry(
      6,
      500,
      { preferredWidth: full.width - 10 },
    )
    const viewport = createGraphViewport(narrow, 0)
    const { container } = render(
      <CommitGraph rows={rows} first={0} end={2} viewport={viewport} head={null} />,
    )
    const marker = narrow.width - narrow.gutter / 2
    const node = container.querySelector('[data-marker="tip"]')!
    const track = container.querySelector(`path[d^="M ${marker} "]`)!

    expect(node.getAttribute('transform')).toBe(`translate(${marker} 14)`)
    expect(track.getAttribute('d')).toContain(`Q ${marker} `)
  })

  it('pins without remounting or clipping the adjacent HEAD ring', () => {
    const adjacent = layoutGraph(
      [commit('head', ['base']), commit('tip', ['base'])],
      [...Array(4).fill('base'), 'head', 'tip'],
    )

    const renderWidth = (preferredWidth: number) => {
      const geometry = computeGraphGeometry(
        6,
        500,
        { preferredWidth },
      )

      return (
        <CommitGraph
          rows={adjacent}
          first={0}
          end={2}
          viewport={createGraphViewport(geometry, 0)}
          head="head"
        />
      )
    }

    const clipEdge = (marker: Element) => {
      const layer = marker.closest('svg')!.parentElement!

      return Number.parseFloat(layer.style.width)
    }

    const { container, rerender } = render(renderWidth(full.width))
    const original = container.querySelector('[data-marker="tip"]')!
    const layer = original.closest('svg')!.parentElement!
    rerender(renderWidth(full.width - 10))
    const pinned = container.querySelectorAll('[data-marker="tip"]')
    const head = container.querySelector('[data-marker="head"]')!
    const headRight = graphLaneCenter(full, 4) + outerRadius(head)
    const tipLeft = graphLaneCenter(full, 5) - outerRadius(original)

    expect(pinned).toHaveLength(1)
    expect(pinned[0]).not.toBe(original)
    expect(layer.contains(original)).toBe(true)
    expect(clipEdge(original)).toBeLessThan(tipLeft)
    expect(clipEdge(head)).toBeGreaterThan(headRight)

    rerender(renderWidth(full.width))
    expect(container.querySelector('[data-marker="tip"]')).toBe(original)
  })

  it('draws a continuous, pixel-aligned track across a virtual window at fractional zoom', () => {
    const history = layoutGraph(
      Array.from({ length: 60 }, (_, i) => commit(String(i), [String(i + 1)])),
      ['pending', '0'],
    )
    const pixelRatio = 1.3
    const geometry = computeGraphGeometry(
      10,
      770,
      { pixelRatio, preferredWidth: 186.4 },
    )
    const { container } = render(
      <CommitGraph
        rows={history}
        first={11}
        end={30}
        viewport={createGraphViewport(geometry, 2.45)}
        head={null}
      />,
    )
    const tracks = container.querySelector('svg > g')!
    const stroke = Number(tracks.getAttribute('stroke-width')) * pixelRatio
    const paths = tracks.querySelectorAll('path')

    expect(paths).toHaveLength(2)
    expect(stroke).toBeCloseTo(Math.round(stroke))

    for (const path of paths) {
      const d = path.getAttribute('d')!
      const leftEdge = Number(d.split(' ')[1]) * pixelRatio - stroke / 2

      expect(d).toMatch(/^M [0-9.]+ -1 V 533$/)
      expect(leftEdge).toBeCloseTo(Math.round(leftEdge))
    }
  })

  it('moves a marker by exactly one physical pixel on each fractional pan step', () => {
    const pixelRatio = Math.fround(1.3)
    const geometry = computeGraphGeometry(
      12,
      840,
      { pixelRatio, preferredWidth: 200 },
    )
    const frame = (pixels: number) => (
      <CommitGraph
        rows={rows}
        first={0}
        end={2}
        viewport={createGraphViewport(geometry, Math.fround(pixels / pixelRatio))}
        head={null}
      />
    )
    const { container, rerender } = render(frame(0))
    const marker = container.querySelector('[data-marker="tip"]')!

    const position = () => {
      const transform = marker.getAttribute('transform')!

      return Number(transform.slice(10).split(' ')[0]) * pixelRatio
    }

    const initial = position()

    for (let step = 1; step <= 50; step++) {
      rerender(frame(step))
      expect(position()).toBeCloseTo(initial - step, 5)
    }
  })

  it('uses the count in a folded marker without changing the through track', () => {
    const window = layoutGraph([commit('first', ['later'])], ['first'])
    const { container } = render(
      <CommitGraph
        rows={window}
        first={0}
        end={1}
        viewport={createGraphViewport(graph, 0)}
        counts={new Map([['first', 23]])}
        head={null}
      />,
    )

    expect(container.querySelector('text')?.textContent).toBe('23')
    const path = container.querySelector('path')!.getAttribute('d')
    expect(path).toMatch(/^M [0-9.]+ -1 V 29$/)
  })

  it('only fades the edges with more history lanes beyond them', () => {
    const start = createGraphViewport(graph, 0)
    const middle = createGraphViewport(graph, graph.maxOffset / 2)
    const end = createGraphViewport(graph, graph.maxOffset)
    const left = `rgb(0 0 0 / 0.5) ${graph.gutter}px`
    const right = `rgb(0 0 0 / 0.5) ${graph.width - graph.gutter}px`

    expect(start.trackMask).not.toContain(left)
    expect(start.trackMask).toContain(right)
    expect(middle.trackMask).toContain(left)
    expect(middle.trackMask).toContain(right)
    expect(end.trackMask).toContain(left)
    expect(end.trackMask).not.toContain(right)
  })

  it('clears stale panning and fading when all lanes fit', () => {
    const fitted = computeGraphGeometry(
      12,
      360,
      { fitAll: true },
    )
    const viewport = createGraphViewport(fitted, graph.maxOffset)

    expect(viewport.offset).toBe(0)
    expect(viewport.trackMask).toBeUndefined()
  })
})
