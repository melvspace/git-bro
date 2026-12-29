import {
  GRAPH_MARGIN,
  authorInitials,
  graphLaneCenter,
  graphTrackLeft,
  graphTrackRight,
  type GraphGeometry,
  type GraphRow,
} from '@git-bro/contracts'
import { CHART_COLORS, THEME_COLORS, hexAlpha } from '../../utils/colors'

export const COMMIT_ROW_HEIGHT = 36

function laneColor(index: number): string {
  return CHART_COLORS[index % CHART_COLORS.length]!
}

function smoothstep(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const a = hexA.replace('#', '')
  const b = hexB.replace('#', '')
  const r = Math.round(
    Number.parseInt(a.slice(0, 2), 16) * (1 - t) + Number.parseInt(b.slice(0, 2), 16) * t,
  )
  const g = Math.round(
    Number.parseInt(a.slice(2, 4), 16) * (1 - t) + Number.parseInt(b.slice(2, 4), 16) * t,
  )
  const bl = Math.round(
    Number.parseInt(a.slice(4, 6), 16) * (1 - t) + Number.parseInt(b.slice(4, 6), 16) * t,
  )
  return `rgb(${r}, ${g}, ${bl})`
}

export function GraphLaneSvg({
  row,
  geometry,
  head,
  offset,
}: {
  row: GraphRow
  geometry: GraphGeometry
  head: boolean
  offset: number
}) {
  const h = COMMIT_ROW_HEIGHT
  const mid = h / 2
  const limit = row.merge ? 6.2 : 12.0
  const fraction = row.merge ? 0.28 : 0.43
  const radius = Math.min(limit, Math.max(1.5, geometry.spacing * fraction))
  const showInitials = !row.merge && radius >= 8
  const strokeWidth = Math.min(2.0, Math.max(0.7, geometry.spacing / 6))

  const laneX = graphLaneCenter(geometry, row.lane) - offset
  const inset = geometry.gutter / 2
  const marker = Math.min(geometry.width - inset, Math.max(inset, laneX))
  const pinProgress = smoothstep(Math.abs(laneX - marker) / GRAPH_MARGIN)
  const baseLaneColor = laneColor(row.lane)
  const nodeColor = lerpHex(baseLaneColor, THEME_COLORS.base, 0.4 * pinProgress)

  const tracksLeft = graphTrackLeft(geometry, offset)
  const tracksRight = graphTrackRight(geometry, offset)
  const trackWidth = Math.max(0, tracksRight - tracksLeft)
  const fade = Math.min(24, trackWidth / 2)
  const fadeLeft = offset > 0 && fade > 0
  const fadeRight = offset < geometry.maxOffset && fade > 0

  const nodeX = graphLaneCenter(geometry, row.lane)
  const top = -1
  const bottom = h + 1

  const segments: Array<{ key: string; d: string; color: string; opacity?: number }> = []

  const pushVertical = (lane: number, y1: number, y2: number, key: string) => {
    const x = graphLaneCenter(geometry, lane)
    const local = x - offset
    if (local < tracksLeft - 2 || local > tracksRight + 2) return
    let opacity = 1
    if (fadeLeft && local - tracksLeft < fade) {
      opacity = Math.min(opacity, smoothstep((local - tracksLeft) / fade))
    }
    if (fadeRight && tracksRight - local < fade) {
      opacity = Math.min(opacity, smoothstep((tracksRight - local) / fade))
    }
    segments.push({
      key,
      d: `M ${x} ${y1} L ${x} ${y2}`,
      color: laneColor(lane),
      opacity,
    })
  }

  const pushConnect = (lane: number, endY: number, key: string) => {
    if (lane === row.lane) {
      pushVertical(lane, mid, endY, key)
      return
    }
    const x = graphLaneCenter(geometry, lane)
    const bend = Math.min(9, Math.abs(x - nodeX) * 0.48)
    const dxSign = Math.sign(nodeX - x)
    const dySign = Math.sign(endY - mid)
    const d = `M ${nodeX} ${mid} L ${x + dxSign * bend} ${mid} Q ${x} ${mid} ${x} ${mid + dySign * bend} L ${x} ${endY}`
    segments.push({ key, d, color: laneColor(lane), opacity: 1 })
  }

  for (let i = 0; i < row.before.length; i++) {
    const pending = row.before[i]
    if (pending === null || pending === row.commit.id) continue
    pushVertical(i, top, bottom, `pass-${i}`)
  }

  for (let i = row.extent - 1; i >= 0; i--) {
    const from = row.before[i] ?? null
    if (from !== null && from !== row.commit.id) continue
    if (from !== null) pushConnect(i, top, `in-${i}`)
    if ((row.after[i] ?? null) !== null) pushConnect(i, bottom, `out-${i}`)
  }

  const clipId = `clip-${row.commit.id.slice(0, 8)}-${row.lane}`
  const ringRadius = radius + Math.min(3.3, geometry.spacing * 0.16)
  const headStroke = Math.min(1.8, Math.max(0.8, geometry.spacing / 6))
  const initialsFill = lerpHex('#ffffff', THEME_COLORS.muted, pinProgress)

  return (
    <svg
      width={geometry.width}
      height={h}
      viewBox={`0 0 ${geometry.width} ${h}`}
      className="pointer-events-none shrink-0 block"
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={tracksLeft} y={0} width={trackWidth} height={h} />
        </clipPath>
      </defs>

      {/* Subtle tint starting from the commit marker */}
      <rect
        x={marker}
        y={4}
        width={Math.max(0, geometry.width - marker)}
        height={h - 8}
        fill={hexAlpha(baseLaneColor, 0.073 * (1 - 0.4 * pinProgress))}
      />

      <g clipPath={`url(#${clipId})`}>
        <g transform={`translate(${-offset}, 0)`}>
          {segments.map((seg) => (
            <path
              key={seg.key}
              d={seg.d}
              fill="none"
              stroke={seg.color}
              strokeWidth={strokeWidth}
              strokeOpacity={seg.opacity}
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

      <circle
        cx={marker}
        cy={mid}
        r={radius}
        fill={showInitials ? lerpHex(THEME_COLORS.base, baseLaneColor, 0.61) : nodeColor}
      />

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

export function rowTintStyle(row: GraphRow, selected: boolean) {
  if (selected) return { backgroundColor: THEME_COLORS.edge }
  return { backgroundColor: hexAlpha(laneColor(row.lane), 0.073) }
}
