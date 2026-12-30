import { computeGraphGeometry, layoutGraph, type Commit } from '@git3/contracts'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import {
  createGraphViewport,
  GraphLaneSvg,
} from '../features/history/GraphCanvasRow'

function commit(id: string, parents: string[]): Commit {
  return { id, parents, subject: id, date: '2026-12-30', author: 'Ava' }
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

  it('fades straight tracks and overlapping bends together behind the markers', () => {
    const viewport = createGraphViewport(graph, 0)
    const { container } = render(
      <>
        {rows.map((row) => (
          <GraphLaneSvg
            key={row.commit.id}
            row={row}
            viewport={viewport}
            head={row.commit.id === 'tip'}
          />
        ))}
      </>,
    )

    expect(container.querySelector('path[d*="Q"]')).toBeTruthy()
    expect(viewport.trackMask).toContain('linear-gradient')

    for (const svg of container.querySelectorAll('svg')) {
      const tracks = svg.querySelector('g')!

      expect(tracks.style.maskImage).toBe(viewport.trackMask)
      expect(tracks.style.maskOrigin).toBe('view-box')
      expect(tracks.querySelector('circle, text, [stroke-opacity]')).toBeNull()
      expect(tracks.querySelectorAll('path')).toHaveLength(6)
    }
  })

  it('keeps the last track and its bend aligned with a newly pinned marker', () => {
    const narrow = computeGraphGeometry(
      6,
      500,
      { preferredWidth: 170 },
    )
    const viewport = createGraphViewport(narrow, 0)
    const { container } = render(
      <>
        <GraphLaneSvg row={rows[0]!} viewport={viewport} head={false} />
        <GraphLaneSvg row={rows[1]!} viewport={viewport} head={false} />
      </>,
    )
    const marker = container.querySelector('circle')!.getAttribute('cx')
    const [tip, base] = container.querySelectorAll('svg')

    expect(Number(marker)).toBe(narrow.width - narrow.gutter / 2)
    expect(tip!.querySelector(`path[d^="M ${marker} "]`)).toBeTruthy()
    expect(base!.querySelector(`path[d*="Q ${marker} "]`)).toBeTruthy()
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
