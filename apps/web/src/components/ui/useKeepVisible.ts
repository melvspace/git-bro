import { useLayoutEffect, useRef, type RefObject } from 'react'

interface Selection {
  index: number
  itemSize: number
  horizontal?: boolean
  revealKey?: string
}

interface Measurement {
  element: HTMLElement
  extent: number
  itemSize: number
  index: number
  revealKey?: string
}

export function revealOffset(
  offset: number,
  extent: number,
  index: number,
  itemSize: number,
) {
  const start = index * itemSize
  const end = start + itemSize

  return Math.min(start, Math.max(offset, end - extent))
}

// Resizing should keep a fully visible selection in view without undoing a scroll.
export function useKeepVisible(
  ref: RefObject<HTMLElement | null>,
  { index, itemSize, horizontal = false, revealKey }: Selection,
) {
  const previous = useRef<Measurement | null>(null)
  const lastScroll = useRef(-Infinity)
  const applied = useRef<number | null>(null)

  useLayoutEffect(() => {
    const element = ref.current

    if (!element || index < 0) {
      previous.current = null

      return
    }

    const position = horizontal ? 'scrollLeft' : 'scrollTop'

    const adjust = () => {
      const extent = horizontal ? element.clientWidth : element.clientHeight

      if (extent <= 0 || itemSize <= 0) return

      const before = previous.current
      const offset = element[position]
      previous.current = { element, extent, itemSize, index, revealKey }
      const changed = !before
        || before.element !== element
        || before.index !== index
        || before.revealKey !== revealKey

      if (changed) {
        if (revealKey === undefined) return
      } else {
        const start = before.index * before.itemSize
        const end = start + before.itemSize

        if (
          (extent >= before.extent && itemSize === before.itemSize)
          || start < offset - 0.5
          || end > offset + before.extent + 0.5
          || performance.now() - lastScroll.current < 120
        ) {
          return
        }
      }

      const target = revealOffset(
        offset,
        extent,
        index,
        itemSize,
      )

      if (Math.abs(target - offset) > 0.5) {
        element[position] = target
        applied.current = element[position]
      }
    }

    const onScroll = () => {
      if (element[position] !== applied.current) lastScroll.current = performance.now()

      applied.current = null
    }

    adjust()
    const observer = new ResizeObserver(adjust)
    observer.observe(element)
    element.addEventListener('scroll', onScroll)

    return () => {
      observer.disconnect()
      element.removeEventListener('scroll', onScroll)
    }
  }, [ref, index, itemSize, horizontal, revealKey])
}
