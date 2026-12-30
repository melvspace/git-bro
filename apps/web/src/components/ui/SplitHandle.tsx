import { useEffect, useRef } from 'react'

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

  useEffect(() => () => cleanupRef.current?.(), [])

  useEffect(() => {
    onDragRef.current = onDrag
  }, [onDrag])

  useEffect(() => {
    onEndRef.current = onEnd
  }, [onEnd])

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return

    e.preventDefault()
    cleanupRef.current?.()
    let last = isHorizontal ? e.clientX : e.clientY

    const onMove = (ev: PointerEvent) => {
      const current = isHorizontal ? ev.clientX : ev.clientY
      const delta = current - last
      last = current

      if (delta !== 0) onDragRef.current(delta)
    }

    const onUp = () => {
      cleanupRef.current?.()
      onEndRef.current?.()
    }

    cleanupRef.current = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('blur', onUp)
      cleanupRef.current = null
    }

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
        offset !== undefined ? 'absolute z-20' : 'relative shrink-0 z-20',
        isHorizontal
          ? 'top-0 bottom-0 w-2 cursor-col-resize group'
          : 'left-0 right-0 h-2 cursor-row-resize group',
        className,
      ].join(' ')}
    >
      <div
        className={[
          'absolute bg-transparent transition-colors group-hover:bg-accent/80',
          isHorizontal ? 'left-[3px] top-0 bottom-0 w-[2px]' : 'top-[3px] left-0 right-0 h-[2px]',
        ].join(' ')}
      />
    </div>
  )
}
