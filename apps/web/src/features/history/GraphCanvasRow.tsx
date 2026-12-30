import {
  GRAPH_MARGIN,
  authorInitials,
  graphLaneCenter,
  graphTrackLeft,
  graphTrackRight,
  type GraphGeometry,
  type GraphRow,
} from '@git3/contracts'
import { CHART_COLORS, THEME_COLORS } from '../../utils/colors'

export const COMMIT_ROW_HEIGHT = 36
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
  const offset = Math.max(0, Math.min(scrollLeft, geometry.maxOffset))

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

export function GraphLaneSvg({
  row,
  viewport,
  head,
}: {
  row: GraphRow
  viewport: GraphViewport
  head: boolean
}) {
  const { geometry, offset, trackMask } = viewport
  const h = COMMIT_ROW_HEIGHT
  const mid = h / 2
  const limit = row.merge ? 6.2 : 12.0
  const fraction = row.merge ? 0.28 : 0.43
  const radius = Math.min(limit, Math.max(1.5, geometry.spacing * fraction))
  const showInitials = !row.merge && radius >= 8
  const strokeWidth = Math.min(2.0, Math.max(0.7, geometry.spacing / 6))

  const inset = geometry.gutter / 2
  const left = offset + inset
  const right = offset + geometry.width - inset

  // A partially visible track must meet its marker as the marker pins to the edge.
  const pin = (x: number) => Math.min(right, Math.max(left, x))
  const laneX = graphLaneCenter(geometry, row.lane)
  const nodeX = pin(laneX)
  const marker = nodeX - offset
  const pinProgress = smoothstep(Math.abs(laneX - nodeX) / GRAPH_MARGIN)
  const baseLaneColor = laneColor(row.lane)
  const strength = 1 - 0.4 * pinProgress
  const nodeColor = lerpHex(
    THEME_COLORS.base,
    baseLaneColor,
    strength,
  )
  const nodeFill = showInitials
    ? lerpHex(
        THEME_COLORS.base,
        baseLaneColor,
        0.61 * strength,
      )
    : nodeColor

  const segments: Array<{ key: string; d: string; color: string }> = []

  const addTrack = (lane: number, kind: 'pass' | 'in' | 'out') => {
    const center = graphLaneCenter(geometry, lane)
    const x = pin(center)
    const endY = kind === 'in' ? -1 : h + 1
    let d: string

    if (kind === 'pass' || lane === row.lane) {
      if (center < offset || center > offset + geometry.width) return

      d = `M ${x} ${kind === 'pass' ? -1 : mid} V ${endY}`
    } else {
      if (x === nodeX) return

      const bend = Math.min(9, Math.abs(x - nodeX) * 0.48)
      const turnX = x + Math.sign(nodeX - x) * bend
      const turnY = mid + Math.sign(endY - mid) * bend
      d = [
        `M ${nodeX} ${mid} H ${turnX}`,
        `Q ${x} ${mid} ${x} ${turnY} V ${endY}`,
      ].join(' ')
    }

    segments.push({ key: `${kind}-${lane}`, d, color: laneColor(lane) })
  }

  for (let i = 0; i < row.before.length; i++) {
    const pending = row.before[i]

    if (pending === null || pending === row.commit.id) continue

    addTrack(i, 'pass')
  }

  for (let i = row.extent - 1; i >= 0; i--) {
    const from = row.before[i] ?? null

    if (from !== null && from !== row.commit.id) continue

    if (from !== null) addTrack(i, 'in')
    if ((row.after[i] ?? null) !== null) addTrack(i, 'out')
  }

  const ringRadius = radius + Math.min(3.3, geometry.spacing * 0.16)
  const headStroke = Math.min(1.8, Math.max(0.8, geometry.spacing / 6))
  const initialsFill = lerpHex(
    '#ffffff',
    THEME_COLORS.muted,
    pinProgress,
  )

  return (
    <svg
      aria-hidden="true"
      width={geometry.width}
      height={h}
      viewBox={`0 0 ${geometry.width} ${h}`}
      className="pointer-events-none block shrink-0 overflow-hidden"
    >
      {/* Fade overlapping strokes together, in viewport coordinates, behind the markers. */}
      <g
        style={{
          maskImage: trackMask,
          maskOrigin: 'view-box',
          maskClip: 'view-box',
          maskRepeat: 'no-repeat',
        }}
      >
        <g transform={`translate(${-offset}, 0)`}>
          {segments.map((seg) => (
            <path
              key={seg.key}
              d={seg.d}
              fill="none"
              stroke={seg.color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
            />
          ))}
        </g>
      </g>

      {head && (
        <>
          <circle cx={marker} cy={mid} r={ringRadius} fill={THEME_COLORS.base} />
          <circle
            cx={marker}
            cy={mid}
            r={ringRadius}
            fill="none"
            stroke={THEME_COLORS.green}
            strokeWidth={headStroke}
          />
        </>
      )}

      <circle cx={marker} cy={mid} r={radius} fill={nodeFill} />

      {showInitials && (
        <>
          <circle
            cx={marker}
            cy={mid}
            r={radius - 0.5}
            fill="none"
            stroke={nodeColor}
            strokeWidth={1}
          />
          <text
            x={marker}
            y={mid}
            textAnchor="middle"
            dominantBaseline="central"
            fill={initialsFill}
            fontSize={radius < 10 ? 8.5 : 10}
            fontWeight={700}
          >
            {authorInitials(row.commit.author)}
          </text>
        </>
      )}
    </svg>
  )
}
