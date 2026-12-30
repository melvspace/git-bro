import { useLayoutEffect, useRef } from 'react'
import { flushSync } from 'react-dom'

export function SplitHandle({
  axis,
  offset,
  label = 'Resize pane',
  min,
  max,
  onDrag,
  onEnd,
  onReset,
  className = '',
}: {
  axis: 'horizontal' | 'vertical'
  offset?: number
  label?: string
  min?: number
  max?: number
  onDrag: (delta: number) => void
  onEnd?: () => void
  onReset?: () => void
  className?: string
}) {
  const cleanupRef = useRef<(() => void) | null>(null)
  const onDragRef = useRef(onDrag)
  const onEndRef = useRef(onEnd)
  const isHorizontal = axis === 'horizontal'

  useLayoutEffect(() => () => cleanupRef.current?.(), [])

  useLayoutEffect(() => {
    onDragRef.current = onDrag
    onEndRef.current = onEnd
  }, [onDrag, onEnd])

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return

    e.preventDefault()
    cleanupRef.current?.()
    const handle = e.currentTarget
    const pointer = e.pointerId
    const origin = isHorizontal ? e.clientX : e.clientY
    const zoom = handle.currentCSSZoom || 1
    const start = offset ?? 0
    let last = start

    if (e.isTrusted) handle.setPointerCapture(pointer)

    handle.dataset.dragging = 'true'

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointer) return

      // Keep the grab point even when the pointer travels beyond either limit.
      const position = isHorizontal ? ev.clientX : ev.clientY
      const desired = start + (position - origin) / zoom
      const current = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, desired))
      const delta = current - last
      last = current

      // Native pointer moves arrive before paint. Commit the pane and splitter
      // together so a deferred React update cannot leave either one a frame behind.
      if (delta !== 0) flushSync(() => onDragRef.current(delta))
    }

    const onUp = (event: Event) => {
      if ('pointerId' in event && event.pointerId !== pointer) return

      cleanupRef.current?.()
      onEndRef.current?.()
    }

    cleanupRef.current = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('blur', onUp)
      handle.removeEventListener('lostpointercapture', onUp)
      delete handle.dataset.dragging
      cleanupRef.current = null

      if (handle.hasPointerCapture?.(pointer)) handle.releasePointerCapture(pointer)
    }

    handle.addEventListener('lostpointercapture', onUp)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    window.addEventListener('blur', onUp)
  }

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' && onReset) {
      event.preventDefault()
      onReset()

      return
    }

    const decrease = isHorizontal ? 'ArrowLeft' : 'ArrowUp'
    const increase = isHorizontal ? 'ArrowRight' : 'ArrowDown'

    if (event.key !== decrease && event.key !== increase) return

    event.preventDefault()
    const step = event.shiftKey ? 40 : 10
    onDrag(event.key === decrease ? -step : step)
    onEnd?.()
  }

  const style =
    offset !== undefined
      ? isHorizontal
        ? { left: offset - 4 }
        : { top: offset - 4 }
      : undefined

  return (
    <div
      role="separator"
      tabIndex={0}
      title={`${label} · Drag or use arrow keys${onReset ? ' · Double-click or press Enter to reset' : ''}`}
      aria-label={label}
      aria-valuenow={offset === undefined ? undefined : Math.round(offset)}
      aria-valuemin={min === undefined ? undefined : Math.round(min)}
      aria-valuemax={max === undefined ? undefined : Math.round(max)}
      aria-orientation={isHorizontal ? 'vertical' : 'horizontal'}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onDoubleClick={onReset}
      style={style}
      className={[
        'touch-none select-none',
        offset !== undefined ? 'absolute z-20' : 'relative shrink-0 z-20',
        isHorizontal
          ? 'top-0 bottom-0 w-2 cursor-col-resize group'
          : 'left-0 right-0 h-2 cursor-row-resize group',
        className,
      ].join(' ')}
    >
      <div
        className={[
          'pointer-events-none absolute bg-transparent transition-colors group-hover:bg-accent/80 group-data-[dragging]:bg-accent',
          isHorizontal ? 'left-[3px] top-0 bottom-0 w-[2px]' : 'top-[3px] left-0 right-0 h-[2px]',
        ].join(' ')}
      />
    </div>
  )
}
