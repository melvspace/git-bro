import { REF_GROUPS, type RefGroupId, type RefNode } from '@git3/contracts'

export interface RefSection {
  header: RefNode
  rows: RefNode[]
}

export type SectionWeights = ReadonlyMap<RefGroupId, number>

export function readWeights(saved: string[]) {
  const weights = new Map<RefGroupId, number>()

  for (let i = 0; i + 1 < saved.length; i += 2) {
    const group = REF_GROUPS.find((entry) => entry.prefix === saved[i])
    const weight = Number(saved[i + 1])

    if (group && weight > 0 && weight <= REF_GROUPS.length) {
      weights.set(group.prefix, weight)
    }
  }

  return weights
}

export function rowHeight(group: RefGroupId) {
  return group === 'worktrees' ? 44 : 27
}

interface Pane extends RefSection {
  id: RefGroupId
  rowHeight: number
  height: number
  limit: number
  bottom: number
}

function distribute(
  open: Pane[],
  available: number,
  weights: SectionWeights,
) {
  let free = available
  const growing = open.filter((pane) => pane.rows.length > 1)

  for (const pane of open) {
    pane.height = pane.rowHeight
    free -= pane.rowHeight
  }

  // Before the first drag, give the shortest pane another whole row when possible.
  if (!weights.size) {
    while (free > 0 && growing.length) {
      let next: Pane | undefined

      for (const pane of growing) {
        if (pane.rowHeight > free) continue
        if (!next || pane.height < next.height) next = pane
      }

      next ??= growing.at(-1)!
      const extra = Math.min(free, next.rowHeight)
      next.height += extra
      free -= extra

      if (next.height >= next.limit) growing.splice(growing.indexOf(next), 1)
    }

    return
  }

  // Redistribute any unused share when a short list reaches its full height.
  const weight = (pane: Pane) => weights.get(pane.id) ?? 1

  while (free > 0.01 && growing.length) {
    const share = free / growing.reduce((sum, pane) => sum + weight(pane), 0)

    for (const pane of growing) {
      const extra = Math.min(pane.limit - pane.height, share * weight(pane))
      pane.height += extra
      free -= extra
    }

    for (let i = growing.length - 1; i >= 0; i--) {
      if (growing[i]!.height >= growing[i]!.limit) growing.splice(i, 1)
    }
  }
}

export function layoutSections(
  sections: RefSection[],
  height: number,
  preferred: RefGroupId,
  weights: SectionWeights,
) {
  const panes = sections.map(({ header, rows }): Pane => {
    const size = rowHeight(header.group)

    return {
      header,
      rows,
      id: header.group,
      rowHeight: size,
      height: 0,
      limit: rows.length * size,
      bottom: 0,
    }
  })
  let open = panes.filter((pane) => pane.limit > 0)
  const tallest = Math.max(0, ...open.map((pane) => pane.rowHeight))
  const headerHeight = height >= panes.length * 28 + tallest ? 28 : 22
  const available = Math.max(tallest, height - panes.length * headerHeight)
  const minimum = open.reduce((sum, pane) => sum + pane.rowHeight, 0)

  if (available < minimum) {
    open = [open.find((pane) => pane.id === preferred) ?? open[0]!]
  }

  distribute(
    open,
    available,
    weights,
  )
  let bottom = 0

  for (const pane of panes) {
    bottom += headerHeight
    const top = Math.round(bottom)
    bottom += pane.height
    pane.bottom = Math.round(bottom)
    pane.height = pane.bottom - top
  }

  const flexible = open.filter((pane) => pane.rows.length > 1)
  const splits = flexible.flatMap((first, index) => {
    const second = flexible[index + 1]

    if (!second) return []

    const up = Math.min(
      first.height - first.rowHeight,
      second.limit - second.height,
    )
    const down = Math.min(
      second.height - second.rowHeight,
      first.limit - first.height,
    )

    if (!up && !down) return []

    return [{ first, second, up, down }]
  })

  return { panes, headerHeight, splits, flexible }
}

export function resizeSections(
  layout: ReturnType<typeof layoutSections>,
  id: RefGroupId,
  delta: number,
  weights: SectionWeights,
): SectionWeights {
  const split = layout.splits.find(({ first }) => first.id === id)

  if (!split) return weights

  const { first, second, up, down } = split
  const shift = Math.min(down, Math.max(-up, delta))

  if (!shift) return weights

  const next = new Map(weights)
  const { flexible } = layout
  const spare = flexible.reduce(
    (sum, pane) => sum + pane.height - pane.rowHeight,
    0,
  )

  for (const pane of flexible) {
    const change = pane === first ? shift : pane === second ? -shift : 0
    const share = (pane.height + change - pane.rowHeight) / spare
    next.set(pane.id, Math.max(0.0001, share * flexible.length))
  }

  return next
}
