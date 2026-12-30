import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useKeepVisible } from '../components/ui/useKeepVisible'

let resize: () => void

beforeEach(() => {
  class Observer {
    constructor(callback: () => void) {
      resize = callback
    }

    observe() {}
    disconnect() {}
  }

  vi.stubGlobal('ResizeObserver', Observer)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function List({
  index,
  horizontal = false,
  itemSize = 30,
  revealKey,
}: {
  index: number
  horizontal?: boolean
  itemSize?: number
  revealKey?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useKeepVisible(ref, { index, horizontal, itemSize, revealKey })

  return <div ref={ref} role="region" />
}

describe('Keeping a selection visible', () => {
  for (const horizontal of [false, true]) {
    const axis = horizontal ? 'horizontal' : 'vertical'

    it(`tracks a shrinking ${axis} list without bringing back offscreen rows`, () => {
      const { rerender } = render(<List index={4} horizontal={horizontal} />)
      const list = screen.getByRole('region')
      const position = horizontal ? 'scrollLeft' : 'scrollTop'
      let extent = 180
      Object.defineProperty(
        list,
        horizontal ? 'clientWidth' : 'clientHeight',
        { get: () => extent },
      )

      resize()
      expect(list[position]).toBe(0)
      extent = 100
      resize()
      expect(list[position]).toBe(50)
      fireEvent.scroll(list)
      extent = 80
      resize()
      expect(list[position]).toBe(70)

      list[position] = 300
      extent = 70
      resize()
      expect(list[position]).toBe(300)
      rerender(<List index={20} horizontal={horizontal} />)
      extent = 60
      resize()
      expect(list[position]).toBe(300)
      rerender(<List index={11} horizontal={horizontal} />)
      extent = 45
      resize()
      expect(list[position]).toBe(315)

      extent = 180
      resize()
      expect(list[position]).toBe(315)
    })
  }

  it('respects manual scrolling and partially visible selections', () => {
    const { rerender } = render(<List index={4} />)
    const list = screen.getByRole('region')
    let height = 140
    Object.defineProperty(
      list,
      'clientHeight',
      { get: () => height },
    )

    resize()
    height = 100
    resize()
    expect(list.scrollTop).toBe(0)

    rerender(<List index={2} />)
    list.scrollTop = 10
    fireEvent.scroll(list)
    height = 65
    resize()
    expect(list.scrollTop).toBe(10)
  })

  it('accounts for changing tab widths and explicitly selected tabs', () => {
    const { rerender } = render(<List index={2} horizontal revealKey="a" />)
    const list = screen.getByRole('region')
    Object.defineProperty(
      list,
      'clientWidth',
      { value: 100 },
    )

    resize()
    rerender(<List index={2} horizontal itemSize={45} revealKey="a" />)
    expect(list.scrollLeft).toBe(35)

    list.scrollLeft = 0
    rerender(<List index={2} horizontal itemSize={50} revealKey="a" />)
    expect(list.scrollLeft).toBe(0)
    rerender(<List index={2} horizontal itemSize={50} revealKey="b" />)
    expect(list.scrollLeft).toBe(50)
  })
})
