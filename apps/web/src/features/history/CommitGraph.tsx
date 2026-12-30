import {
  GRAPH_MARGIN,
  authorInitials,
  graphLaneCenter,
  graphTrackLeft,
  graphTrackRight,
  type GraphGeometry,
  type GraphRow,
} from '@git3/contracts'
import { memo } from 'react'
import { CHART_COLORS, THEME_COLORS } from '../../utils/colors'

export const COMMIT_ROW_HEIGHT = 28
const TRACK_FADE_WIDTH = 24
const FADE_STEPS = 8

export interface GraphViewport {
  readonly geometry: GraphGeometry
  readonly offset: number
  readonly trackMask?: string
}

function laneColor(index: number): string {
  return CHART_COLORS[index % CHART_COLORS.length]!
}

function smoothstep(t: number): number {
  const x = Math.min(1, Math.max(0, t))

  return x * x * (3 - 2 * x)
}

export function createGraphViewport(
  geometry: GraphGeometry,
  scrollLeft: number,
): GraphViewport {
  const { pixelRatio, maxOffset } = geometry
  const pan = Math.round(scrollLeft * pixelRatio) / pixelRatio
  const offset = Math.max(0, Math.min(pan, maxOffset))

  if (!geometry.maxOffset) return { geometry, offset }

  const left = graphTrackLeft(geometry, offset)
  const right = graphTrackRight(geometry, offset)
  const fade = Math.min(TRACK_FADE_WIDTH, right - left)
  const stops: string[] = []

  // Center each fade on the visibility boundary so the next full lane stays clear.
  const addEdge = (center: number, reverse: boolean) => {
    for (let step = 0; step <= FADE_STEPS; step++) {
      const t = step / FADE_STEPS
      const alpha = smoothstep(reverse ? 1 - t : t)
      const x = center + (t - 0.5) * fade
      stops.push(`rgb(0 0 0 / ${alpha}) ${x}px`)
    }
  }

  if (offset > 0) addEdge(left, false)
  if (offset < geometry.maxOffset) addEdge(right, true)

  return {
    geometry,
    offset,
    trackMask: `linear-gradient(to right, ${stops.join(', ')})`,
  }
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const channel = (start: number) => {
    const a = Number.parseInt(hexA.slice(start, start + 2), 16)
    const b = Number.parseInt(hexB.slice(start, start + 2), 16)

    return Math.round(a * (1 - t) + b * t)
  }

  return `rgb(${channel(1)}, ${channel(3)}, ${channel(5)})`
}

interface Marker {
  row: GraphRow
  x: number
  y: number
  pinProgress: number
  clipped?: boolean
}

function drawGraph(
  rows: readonly GraphRow[],
  first: number,
  viewport: GraphViewport,
) {
  const { geometry, offset } = viewport
  const { pixelRatio, spacing, width, gutter } = geometry
  const thickness = Math.min(2, spacing / 6)
  const strokePixels = Math.max(1, Math.round(thickness * pixelRatio))
  const strokeWidth = strokePixels / pixelRatio
  const half = strokePixels / 2

  // Odd-width strokes need half-pixel centers to put both edges on pixels.
  const snap = (value: number) => {
    // Chromium reports fractional zoom as a float. Resolve half-pixel ties
    // consistently as the same lane moves through the viewport.
    const physical = Math.round(value * pixelRatio * 1000) / 1000

    return (Math.round(physical - half) + half) / pixelRatio
  }
  const inset = gutter / 2

  const laneX = (lane: number) => graphLaneCenter(geometry, lane) - offset

  const pin = (x: number) => snap(Math.max(inset, Math.min(width - inset, x)))

  const top = Math.round(first * COMMIT_ROW_HEIGHT * pixelRatio) / pixelRatio
  const height = rows.length * COMMIT_ROW_HEIGHT
  const paths = new Map<number, string>()
  const pinned: Marker[] = []

  // Clip even and odd lanes separately. The HEAD ring can reach past the
  // next lane's midpoint, but never halfway to the next lane in its layer.
  const stationary = Array.from({ length: 2 }, () => ({
    markers: [] as Marker[],
    clipWidth: width,
  }))

  // Leave straight tracks open across rows. Only starts, ends and bends add commands.
  rows[0]?.before.forEach((parent, lane) => {
    const x = laneX(lane)

    if (parent && x >= 0 && x <= width) paths.set(lane, `M ${pin(x)} -1`)
  })

  rows.forEach((row, index) => {
    const center = laneX(row.lane)
    const marker = pin(center)
    const y = snap((first + index + 0.5) * COMMIT_ROW_HEIGHT) - top
    const pinDistance = Math.max(
      0,
      inset - center,
      center - width + inset,
    )

    // Keep each layer painted as the divider crosses a lane.
    if (center >= inset && center <= geometry.maxWidth - inset) {
      const x = snap(center)
      const clipped = pinDistance > 0
      const layer = stationary[row.lane % 2]!
      layer.markers.push({ row, x, y, pinProgress: 0, clipped })

      if (clipped) layer.clipWidth = Math.min(layer.clipWidth, x - spacing)
    }

    if (pinDistance > 0) {
      pinned.push({
        row,
        x: marker,
        y,
        pinProgress: smoothstep(pinDistance / GRAPH_MARGIN),
      })
    }

    const connect = (lane: number) => {
      const parent = row.before[lane]
      const incoming = parent === row.commit.id

      if (parent && !incoming) return

      const outgoing = Boolean(row.after[lane])

      if (!incoming && !outgoing) return
      if (lane === row.lane && incoming && outgoing) return

      const position = laneX(lane)
      const outside = position < 0 || position > width
      const x = pin(position)
      let path = paths.get(lane) ?? ''

      if (x === marker) {
        if (outside) return

        path += incoming ? ` V ${y}` : ` M ${x} ${y}`
      } else {
        const bend = Math.min(9, Math.abs(x - marker) * 0.48)
        const turn = x + Math.sign(marker - x) * bend

        if (incoming) {
          path += outside ? ` M ${x} ${y - bend}` : ` V ${y - bend}`
          path += ` Q ${x} ${y} ${turn} ${y} H ${marker}`
        }

        if (outgoing) {
          path += ` M ${marker} ${y} H ${turn} Q ${x} ${y} ${x} ${y + bend}`
        }
      }

      paths.set(lane, path)
    }

    if (row.hasBends) {
      for (let lane = row.extent - 1; lane >= 0; lane--) connect(lane)
    } else {
      connect(row.lane)
    }
  })

  const last = rows.at(-1)

  for (const [lane, path] of paths) {
    const x = laneX(lane)

    if (last?.after[lane] && x >= 0 && x <= width) {
      paths.set(lane, `${path} V ${height + 1}`)
    }
  }

  return { paths, pinned, stationary, top, height, strokeWidth }
}

function CommitMarker({
  marker,
  spacing,
  head,
  count,
}: {
  marker: Marker
  spacing: number
  head: boolean
  count?: number
}) {
  const { row, x, y, pinProgress } = marker

  // Keep full-size labels at regular spacing, including fractional zoom.
  const limit = row.merge ? 5.2 : 10
  const fraction = row.merge ? 0.28 : 0.52
  const radius = Math.min(limit, Math.max(1.5, spacing * fraction))
  const showLabel = !row.merge && radius >= 8
  const base = laneColor(row.lane)
  const strength = 1 - 0.4 * pinProgress
  const color = lerpHex(
    THEME_COLORS.base,
    base,
    strength,
  )
  const fill = showLabel
    ? lerpHex(
        THEME_COLORS.base,
        base,
        (count ? 0.28 : 0.61) * strength,
      )
    : color
  const label = count
    ? count > 99 ? '99+' : String(count)
    : authorInitials(row.commit.author)

  return (
    <g
      data-marker={marker.clipped ? undefined : row.commit.id}
      transform={`translate(${x} ${y})`}
    >
      {head && (
        <circle
          r={radius + Math.min(2.4, spacing * 0.16)}
          fill={THEME_COLORS.base}
          stroke={THEME_COLORS.green}
          strokeWidth={Math.min(1.6, Math.max(0.8, spacing / 6))}
        />
      )}
      <circle
        r={showLabel ? radius - 0.5 : radius}
        fill={fill}
        stroke={showLabel ? color : undefined}
        strokeWidth={showLabel ? 1 : undefined}
      />
      {showLabel && (
        <text
          textAnchor="middle"
          dominantBaseline="central"
          fill={lerpHex(
            '#ffffff',
            THEME_COLORS.muted,
            pinProgress,
          )}
          fontSize={label.length > 2 ? 8 : radius < 10 ? 8.5 : 10}
          fontWeight={700}
        >
          {label}
        </text>
      )}
    </g>
  )
}

// One mask for the virtual window avoids fractional clips between adjacent rows.
export const CommitGraph = memo(function CommitGraph({
  rows,
  first,
  end,
  viewport,
  head,
  counts,
}: {
  rows: readonly GraphRow[]
  first: number
  end: number
  viewport: GraphViewport
  head: string | null
  counts?: ReadonlyMap<string, number>
}) {
  const { geometry, trackMask } = viewport
  const {
    paths,
    pinned,
    stationary,
    top,
    height,
    strokeWidth,
  } = drawGraph(
    rows.slice(first, end),
    first,
    viewport,
  )

  const node = (marker: Marker) => (
    <CommitMarker
      key={marker.row.commit.id}
      marker={marker}
      spacing={geometry.spacing}
      head={marker.row.commit.id === head}
      count={counts?.get(marker.row.commit.id)}
    />
  )

  return (
    <>
      <svg
        aria-hidden="true"
        data-commit-graph=""
        width={geometry.width}
        height={height}
        style={{ top }}
        className="pointer-events-none absolute left-0 block overflow-hidden"
      >
        <g
          fill="none"
          strokeWidth={strokeWidth}
          style={{
            maskImage: trackMask,
            maskOrigin: 'view-box',
            maskClip: 'view-box',
            maskRepeat: 'no-repeat',
          }}
        >
          {Array.from(paths, ([lane, path]) => (
            <path key={lane} d={path.trim()} stroke={laneColor(lane)} />
          ))}
        </g>
        {pinned.map(node)}
      </svg>
      {stationary.map(({ markers, clipWidth }, index) => {
        if (!markers.length) return null

        return (
          <div
            key={index}
            aria-hidden="true"
            style={{ top, width: clipWidth, height }}
            className="pointer-events-none absolute left-0 overflow-hidden"
          >
            <svg
              width={geometry.maxWidth}
              height={height}
              className="block will-change-transform"
            >
              {markers.map(node)}
            </svg>
          </div>
        )
      })}
    </>
  )
})
