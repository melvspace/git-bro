import { useEffect, useRef } from 'react'

export function SplitHandle({
  axis,
  offset,
  onDrag,
  onEnd,
  onReset,
  className = '',
}: {
  axis: 'horizontal' | 'vertical'
  offset?: number
  onDrag: (delta: number) => void
  onEnd?: () => void
  onReset?: () => void
  className?: string
}) {
  const draggingRef = useRef(false)
  const onDragRef = useRef(onDrag)
  const onEndRef = useRef(onEnd)

  useEffect(() => {
    onDragRef.current = onDrag
  }, [onDrag])

  useEffect(() => {
    onEndRef.current = onEnd
  }, [onEnd])

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    draggingRef.current = true
    let last = axis === 'horizontal' ? e.clientX : e.clientY

    const onMove = (ev: PointerEvent) => {
      if (!draggingRef.current) return
      const current = axis === 'horizontal' ? ev.clientX : ev.clientY
      const delta = current - last
      last = current
      if (delta !== 0) onDragRef.current(delta)
    }

    const onUp = () => {
      if (!draggingRef.current) return
      draggingRef.current = false
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      onEndRef.current?.()
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const isHorizontal = axis === 'horizontal'
  const style =
    offset !== undefined
      ? isHorizontal
        ? { left: offset - 4 }
        : { top: offset - 4 }
      : undefined

  return (
    <div
      role="separator"
      aria-orientation={isHorizontal ? 'vertical' : 'horizontal'}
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
          'absolute bg-transparent transition-colors group-hover:bg-accent/60',
          isHorizontal ? 'left-[3px] top-0 bottom-0 w-[2px]' : 'top-[3px] left-0 right-0 h-[2px]',
        ].join(' ')}
      />
    </div>
  )
}
