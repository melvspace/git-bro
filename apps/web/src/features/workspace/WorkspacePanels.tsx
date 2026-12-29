import { useEffect, useRef, useState, type ReactNode } from 'react'
import { SplitHandle } from '../../components/ui/SplitHandle'
import { useMenuStore } from '../../state/menu-store'
import { usePreferencesStore } from '../../state/preferences-store'

export const COMPACT_PANELS_WIDTH = 900
export const SINGLE_PANE_WIDTH = 680

export function WorkspacePanels({
  references,
  graph,
  details,
  showRefs,
  showDetails,
  overlay,
  onDismissOverlay,
  onWidthChange,
}: {
  references: ReactNode
  graph: ReactNode
  details: ReactNode
  showRefs: boolean
  showDetails: boolean
  overlay: boolean
  onDismissOverlay: () => void
  onWidthChange?: (width: number) => void
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(1200)
  const [refsWidth, setRefsWidth] = useState<number>(
    () => usePreferencesStore.getState().getInt('refsWidth') ?? 226,
  )
  const [detailsWidth, setDetailsWidth] = useState<number>(
    () => usePreferencesStore.getState().getInt('detailsWidth') ?? 0,
  )

  const refsWidthRef = useRef(refsWidth)
  const detailsWidthRef = useRef(detailsWidth)
  refsWidthRef.current = refsWidth
  detailsWidthRef.current = detailsWidth

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setWidth(entry.contentRect.width)
        onWidthChange?.(entry.contentRect.width)
      }
    })
    observer.observe(el)
    if (el.clientWidth > 0) {
      setWidth(el.clientWidth)
      onWidthChange?.(el.clientWidth)
    }
    return () => observer.disconnect()
  }, [onWidthChange])

  const compact = width < COMPACT_PANELS_WIDTH
  const single = width < SINGLE_PANE_WIDTH
  const leftVisible = !compact && showRefs

  useEffect(() => {
    if (!compact || !overlay) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !useMenuStore.getState().menu) {
        e.preventDefault()
        onDismissOverlay()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [compact, overlay, onDismissOverlay])

  const minGraph = Math.min(380, Math.max(120, width - 301))
  const maxLeft = Math.max(180, Math.min(480, width - minGraph - (showDetails ? 302 : 1)))
  const left = leftVisible ? Math.min(maxLeft, Math.max(180, refsWidth)) : 0

  const maxRight = Math.max(300, Math.min(720, width - minGraph - left - (leftVisible ? 2 : 1)))
  const idealRight = detailsWidth > 0 ? detailsWidth : width * 0.3
  const right = single || !showDetails ? width : Math.min(maxRight, Math.max(300, idealRight))

  const showGraph = !single || !showDetails

  const handleLeftDrag = (delta: number) => {
    const base = Math.min(maxLeft, Math.max(180, refsWidthRef.current))
    const next = Math.min(maxLeft, Math.max(180, base + delta))
    refsWidthRef.current = next
    setRefsWidth(next)
  }

  const handleRightDrag = (delta: number) => {
    const currentRight =
      detailsWidthRef.current > 0
        ? Math.min(maxRight, Math.max(300, detailsWidthRef.current))
        : right
    const next = Math.min(maxRight, Math.max(300, currentRight - delta))
    detailsWidthRef.current = next
    setDetailsWidth(next)
  }

  return (
    <div ref={containerRef} className="relative flex min-h-0 flex-1 overflow-hidden">
      <div className="flex h-full w-full min-w-0">
        {leftVisible && (
          <>
            <div style={{ width: left }} className="h-full shrink-0 overflow-hidden">
              {references}
            </div>
            <div className="h-full w-px shrink-0 bg-edge" />
          </>
        )}

        <div className={showGraph ? 'flex min-w-0 flex-1 overflow-hidden' : 'hidden'}>
          {graph}
        </div>

        {showDetails && !single && (
          <>
            <div className="h-full w-px shrink-0 bg-edge" />
            <div style={{ width: right }} className="h-full shrink-0 overflow-hidden">
              {details}
            </div>
          </>
        )}

        {single && showDetails && (
          <div className="flex h-full w-full min-w-0 flex-1 overflow-hidden">{details}</div>
        )}
      </div>

      {leftVisible && (
        <SplitHandle
          axis="horizontal"
          offset={left}
          onDrag={handleLeftDrag}
          onEnd={() =>
            usePreferencesStore.getState().save('refsWidth', Math.round(refsWidthRef.current))
          }
          onReset={() => {
            refsWidthRef.current = 226
            setRefsWidth(226)
            usePreferencesStore.getState().save('refsWidth', 226)
          }}
        />
      )}

      {showDetails && !single && (
        <SplitHandle
          axis="horizontal"
          offset={width - right - 1}
          onDrag={handleRightDrag}
          onEnd={() =>
            usePreferencesStore.getState().save('detailsWidth', Math.round(detailsWidthRef.current))
          }
          onReset={() => {
            detailsWidthRef.current = 0
            setDetailsWidth(0)
            usePreferencesStore.getState().save('detailsWidth', 0)
          }}
        />
      )}

      {compact && overlay && (
        <div
          className="absolute inset-0 z-30 bg-black/40"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onDismissOverlay()
          }}
        >
          <div
            style={{ width: Math.min(width, 280) }}
            className="h-full border-r border-border bg-panel shadow-2xl"
          >
            {references}
          </div>
        </div>
      )}
    </div>
  )
}
