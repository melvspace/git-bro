import { computeGraphGeometry, revealGraphLane } from '@git3/contracts'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'
import { usePreferencesStore } from '../../state/preferences-store'
import { createGraphViewport } from './CommitGraph'

export function useGraphViewport(lanes: number, filtering: boolean) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const hScrollRef = useRef<HTMLDivElement | null>(null)

  const [containerWidth, setContainerWidth] = useState(640)
  const [pixelRatio, setPixelRatio] = useState(window.devicePixelRatio || 1)
  const [graphWidth, setGraphWidth] = useState<number | null>(() =>
    usePreferencesStore.getState().getInt('graphWidth'),
  )
  const [fitGraph, setFitGraph] = useState<boolean>(
    () => usePreferencesStore.getState().getInt('fitGraph') === 1,
  )
  const [fitWidth, setFitWidth] = useState(
    () => usePreferencesStore.getState().getInt('fitGraphWidth') || null,
  )
  const dragWidth = useRef<number | null>(null)
  const [graphOffset, setGraphOffset] = useState(0)

  useLayoutEffect(() => {
    const element = containerRef.current

    if (!element) return

    const measure = (width: number) => {
      if (width <= 0) return

      setContainerWidth(width)
      setPixelRatio((window.devicePixelRatio || 1) * (element.currentCSSZoom || 1))
    }

    const measureViewport = () => {
      const zoom = element.currentCSSZoom || 1
      measure(element.getBoundingClientRect().width / zoom)
    }

    // A neighboring splitter can change the graph budget in this same paint.
    const observer = new ResizeObserver(([entry]) => {
      if (entry) flushSync(() => measure(entry.contentRect.width))
    })

    measureViewport()
    observer.observe(element)
    window.addEventListener('resize', measureViewport)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measureViewport)
    }
  }, [])

  const geometry = useMemo(() => {
    if (filtering) return null

    return computeGraphGeometry(
      lanes,
      containerWidth,
      {
        pixelRatio,
        fitWidth,
        preferredWidth: graphWidth,
        fitAll: fitGraph,
      },
    )
  }, [filtering, lanes, containerWidth, pixelRatio, graphWidth, fitGraph, fitWidth])

  const viewport = useMemo(
    () => geometry && createGraphViewport(geometry, graphOffset),
    [geometry, graphOffset],
  )

  const viewportRef = useRef(viewport)

  useLayoutEffect(() => {
    viewportRef.current = viewport
  }, [viewport])

  useLayoutEffect(() => {
    const limit = geometry?.maxOffset ?? 0

    if (graphOffset <= limit) return

    setGraphOffset(limit)

    if (hScrollRef.current) hScrollRef.current.scrollLeft = limit
  }, [geometry, graphOffset])

  const revealLane = useCallback((lane: number) => {
    const current = viewportRef.current
    const strip = hScrollRef.current

    if (!current?.geometry.maxOffset || !strip) return

    const target = revealGraphLane(
      current.geometry,
      lane,
      current.offset,
    )

    if (target !== current.offset) {
      strip.scrollTo({ left: target, behavior: 'smooth' })
    }
  }, [])

  const toggleFitGraph = () => {
    const prefs = usePreferencesStore.getState()

    if (fitWidth !== null) {
      setFitWidth(null)
      prefs.save('fitGraphWidth', 0)
    }

    setFitGraph(!fitGraph)
    prefs.save('fitGraph', fitGraph ? 0 : 1)
  }

  const handleGraphResize = (delta: number) => {
    if (!geometry || !delta) return

    const start = dragWidth.current ?? geometry.width
    const next = Math.min(
      geometry.maxWidth,
      Math.max(geometry.minWidth, start + delta),
    )

    if (next === start) return

    dragWidth.current = next

    if (fitGraph) setFitWidth(next)
    else setGraphWidth(next)
  }

  const handleGraphResizeEnd = () => {
    const width = dragWidth.current
    dragWidth.current = null

    if (width === null) return

    const key = fitGraph ? 'fitGraphWidth' : 'graphWidth'
    usePreferencesStore.getState().save(key, Math.round(width))
  }

  useEffect(() => {
    const element = containerRef.current

    if (!element) return

    const pan = (event: WheelEvent) => {
      const strip = hScrollRef.current
      const geometry = viewportRef.current?.geometry

      if (!strip || !geometry?.maxOffset || event.ctrlKey) return
      if (!event.shiftKey && Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return

      const localX = (event.clientX - element.getBoundingClientRect().left)
        / (element.currentCSSZoom || 1)
      const delta = event.shiftKey && event.deltaY ? event.deltaY : event.deltaX

      if (!delta || localX >= geometry.width) return

      event.preventDefault()
      strip.scrollLeft += delta
    }

    element.addEventListener(
      'wheel',
      pan,
      { passive: false },
    )

    return () => element.removeEventListener('wheel', pan)
  }, [])

  const handleGraphScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const offset = event.currentTarget.scrollLeft

    // Scroll events precede animation frames, including native smooth scrolling.
    flushSync(() => setGraphOffset(offset))
  }

  return {
    containerRef,
    containerWidth,
    viewport,
    fitGraph,
    toggleFitGraph,
    revealLane,
    hScrollRef,
    handleGraphScroll,
    handleGraphResize,
    handleGraphResizeEnd,
  }
}
