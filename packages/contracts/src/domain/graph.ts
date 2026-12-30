import type { Commit } from '../schemas/domain.js'

export interface GraphRow {
  readonly commit: Commit
  readonly lane: number
  readonly before: readonly (string | null)[]
  readonly after: readonly (string | null)[]
  readonly extent: number
  readonly merge: boolean
  readonly hasBends: boolean
}

export function createFilteredGraphRow(commit: Commit): GraphRow {
  return {
    commit,
    lane: 0,
    before: [],
    after: [],
    extent: 1,
    merge: commit.parents.length > 1,
    hasBends: commit.parents.length > 1,
  }
}

/**
 * Each lane waits for its own parent. Parallel lanes meet at that parent,
 * even when it appears on a later page. Vacancies never shift other lanes.
 */
export function layoutGraph(
  history: readonly Commit[],
  initial: readonly (string | null)[] = [],
): GraphRow[] {
  const lanes: Array<string | null> = [...initial]
  const rows: GraphRow[] = []
  let before: readonly (string | null)[] = initial

  const vacancy = (): number => {
    const free = lanes.indexOf(null)
    return free < 0 ? lanes.length : free
  }

  for (const commit of history) {
    const incoming = lanes.indexOf(commit.id)
    const lane = incoming < 0 ? vacancy() : incoming

    for (let i = 0; i < lanes.length; i++) {
      if (lanes[i] === commit.id) lanes[i] = null
    }

    for (let index = 0; index < commit.parents.length; index++) {
      const parent = commit.parents[index]!
      const slot = index === 0 ? lane : vacancy()
      if (slot === lanes.length) {
        lanes.push(parent)
      } else {
        lanes[slot] = parent
      }
    }

    while (lanes.length > 0 && lanes[lanes.length - 1] === null) {
      lanes.pop()
    }

    const after = [...lanes]
    const merge = commit.parents.length > 1
    const hasBends = merge || before.indexOf(commit.id, lane + 1) >= 0

    rows.push({
      commit,
      lane,
      before,
      after,
      extent: Math.max(lane + 1, Math.max(before.length, after.length)),
      merge,
      hasBends,
    })
    before = after
  }

  return rows
}

const LANE_SPACING = 20
export const GRAPH_MARGIN = 20
export const GRAPH_TITLE_GAP = 8
export const GRAPH_AUTHOR_THRESHOLD = 460

export interface GraphGeometry {
  readonly pixelRatio: number
  readonly width: number
  readonly contentWidth: number
  readonly spacing: number
  readonly minWidth: number
  readonly maxWidth: number
  readonly maxOffset: number
  readonly canToggleFit: boolean
  readonly titleStart: number
  readonly gutter: number
}

export function computeGraphGeometry(
  lanes: number,
  available: number,
  options?: {
    pixelRatio?: number
    preferredWidth?: number | null
    fitAll?: boolean
    fitWidth?: number | null
  },
): GraphGeometry {
  const pixelRatio = options?.pixelRatio ?? 1
  const preferredWidth = options?.preferredWidth ?? null
  const fitAll = options?.fitAll ?? false

  const snap = (value: number) => Math.round(value * pixelRatio) / pixelRatio

  const pitch = snap(LANE_SPACING)
  const span = Math.max(0, lanes - 1)
  const natural = snap(2 * GRAPH_MARGIN + pitch * span)

  // The saved splitter width can come from a history with many more lanes.
  const viewportLimit = Math.max(
    2 * GRAPH_MARGIN,
    available - Math.min(144, available / 2),
  )
  const maxWidth = Math.min(natural, snap(viewportLimit))
  const minWidth = Math.min(maxWidth, snap(102))
  const automatic = Math.max(
    available * 0.45,
    available - GRAPH_TITLE_GAP - GRAPH_AUTHOR_THRESHOLD,
  )
  // Round the automatic budget down. A fraction of a pixel taken from the
  // author column would otherwise make it blink as adjacent panes resize.
  const requested = preferredWidth === null
    ? Math.floor(automatic * pixelRatio) / pixelRatio
    : snap(preferredWidth)
  const regularWidth = clamp(
    requested,
    minWidth,
    maxWidth,
  )
  const width = fitAll
    ? clamp(
        snap(options?.fitWidth ?? maxWidth),
        minWidth,
        maxWidth,
      )
    : regularWidth

  const compact = fitAll && width < natural && span > 0
  const spacing = compact ? Math.max(0, width - 2 * GRAPH_MARGIN) / span : pitch
  const contentWidth = fitAll ? width : natural

  return {
    pixelRatio,
    width,
    contentWidth,
    spacing,
    minWidth,
    maxWidth,
    maxOffset: Math.max(0, contentWidth - width),
    canToggleFit: regularWidth < natural || width < regularWidth,
    titleStart: width + GRAPH_TITLE_GAP,
    gutter: Math.min(34, width / 3),
  }
}

export function graphLaneCenter(geometry: GraphGeometry, lane: number): number {
  return Math.min(geometry.width / 2, GRAPH_MARGIN) + geometry.spacing * lane
}

export function graphTrackLeft(geometry: GraphGeometry, offset: number): number {
  // Open the gutter as the outer lane crosses the margin, up to the viewport edge.
  const progress = clamp(
    offset / GRAPH_MARGIN,
    0,
    1,
  )

  return geometry.gutter * progress
}

export function graphTrackRight(geometry: GraphGeometry, offset: number): number {
  const remaining = geometry.maxOffset - offset

  return geometry.width - graphTrackLeft(geometry, remaining)
}

export function isGraphLaneVisible(
  geometry: GraphGeometry,
  lane: number,
  offset: number,
): boolean {
  const x = graphLaneCenter(geometry, lane) - offset
  return x >= graphTrackLeft(geometry, offset) && x <= graphTrackRight(geometry, offset)
}

export function revealGraphLane(geometry: GraphGeometry, lane: number, offset: number): number {
  if (isGraphLaneVisible(geometry, lane, offset)) return offset

  const inset = Math.min(geometry.width / 2, GRAPH_MARGIN + geometry.spacing)
  const x = graphLaneCenter(geometry, lane)
  const target = x - offset < graphTrackLeft(geometry, offset) ? inset : geometry.width - inset
  return clamp(x - target, 0, geometry.maxOffset)
}

export function authorInitials(author: string): string {
  const name = author.trim()
  if (!name) return '?'
  const parts = name.split(/\s+/)
  const first = Array.from(parts[0] ?? '')[0] ?? ''
  const last = parts.length === 1 ? '' : (Array.from(parts[parts.length - 1] ?? '')[0] ?? '')
  return Array.from(`${first}${last}`.toUpperCase()).slice(0, 2).join('')
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
