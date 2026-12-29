import type { Worktree } from '../schemas/domain.js'

export type RefGroupId = 'worktrees' | 'refs/heads' | 'refs/remotes' | 'refs/tags' | 'stash'

export interface RefGroupMeta {
  readonly prefix: RefGroupId
  readonly label: string
}

export const REF_GROUPS: readonly RefGroupMeta[] = [
  { prefix: 'worktrees', label: 'Worktrees' },
  { prefix: 'refs/heads', label: 'Local branches' },
  { prefix: 'refs/remotes', label: 'Remotes' },
  { prefix: 'refs/tags', label: 'Tags' },
  { prefix: 'stash', label: 'Stashes' },
]

export interface RefNode {
  readonly group: RefGroupId
  readonly path: string
  readonly name: string
  readonly depth: number
  readonly worktree?: Worktree
  readonly folders: Map<string, RefNode>
  readonly leaves: RefNode[]
  count: number
}

export function isSectionNode(node: RefNode): boolean {
  return node.depth === 0
}

export function isRemoteRootNode(node: RefNode): boolean {
  return node.group === 'refs/remotes' && node.depth === 1
}

export function isFolderNode(node: RefNode): boolean {
  return isSectionNode(node) || node.count > 0 || isRemoteRootNode(node)
}

export interface RefTreeData {
  readonly roots: Map<RefGroupId, RefNode>
}

export function buildRefTree(
  refs: Iterable<string>,
  stashes: Readonly<Record<string, string>>,
  options?: {
    filter?: string
    remotes?: readonly string[]
    worktrees?: readonly Worktree[]
  },
): RefTreeData {
  const query = (options?.filter ?? '').toLowerCase()
  const remotes = options?.remotes ?? []
  const worktrees = options?.worktrees ?? []

  const roots = new Map<RefGroupId, RefNode>()
  for (const g of REF_GROUPS) {
    roots.set(g.prefix, {
      group: g.prefix,
      path: g.prefix,
      name: g.label,
      depth: 0,
      folders: new Map(),
      leaves: [],
      count: 0,
    })
  }

  const checkouts = roots.get('worktrees')!
  if (worktrees.length > 1) {
    for (const wt of worktrees) {
      if (!`${wt.label} ${wt.path}`.toLowerCase().includes(query)) continue
      checkouts.count++
      checkouts.leaves.push({
        group: 'worktrees',
        path: wt.path,
        name: wt.label,
        depth: 1,
        worktree: wt,
        folders: new Map(),
        leaves: [],
        count: 0,
      })
    }
  }

  const remoteRoot = roots.get('refs/remotes')!
  for (const name of remotes) {
    if (!name.toLowerCase().includes(query)) continue
    remoteRoot.folders.set(name, {
      group: 'refs/remotes',
      path: `${remoteRoot.path}/${name}`,
      name,
      depth: 1,
      folders: new Map(),
      leaves: [],
      count: 0,
    })
  }

  for (const refPath of refs) {
    const parts = refPath.split('/')
    if (parts[1] === 'remotes') {
      const remote = remotes.find((name) => refPath.startsWith(`refs/remotes/${name}/`))
      if (remote && remote.includes('/')) {
        const slashCount = (remote.match(/\//g) ?? []).length
        parts.splice(2, 1 + slashCount, remote)
      }
    }

    const prefix = `${parts[0]}/${parts[1]}` as RefGroupId
    const parent = roots.get(prefix)
    if (!parent || !refPath.slice(parent.path.length + 1).toLowerCase().includes(query)) {
      continue
    }

    let node = parent
    node.count++

    for (let i = 2; i < parts.length - 1; i++) {
      const part = parts[i]!
      let child = node.folders.get(part)
      if (!child) {
        child = {
          group: node.group,
          path: `${node.path}/${part}`,
          name: part,
          depth: node.depth + 1,
          folders: new Map(),
          leaves: [],
          count: 0,
        }
        node.folders.set(part, child)
      }
      node = child
      node.count++
    }

    node.leaves.push({
      group: node.group,
      path: refPath,
      name: parts[parts.length - 1]!,
      depth: node.depth + 1,
      folders: new Map(),
      leaves: [],
      count: 0,
    })
  }

  const stashSection = roots.get('stash')!
  for (const [key, value] of Object.entries(stashes)) {
    if (!`${key} ${value}`.toLowerCase().includes(query)) continue
    stashSection.count++
    stashSection.leaves.push({
      group: 'stash',
      path: key,
      name: value,
      depth: 1,
      folders: new Map(),
      leaves: [],
      count: 0,
    })
  }

  return { roots }
}

export function visibleRefNodes(
  tree: RefTreeData,
  expanded: ReadonlySet<string>,
  searching = false,
): RefNode[] {
  const rows: RefNode[] = []

  const visit = (node: RefNode) => {
    rows.push(node)
    if (!searching && !expanded.has(node.path)) return
    for (const folder of node.folders.values()) {
      visit(folder)
    }
    rows.push(...node.leaves)
  }

  for (const section of tree.roots.values()) {
    if (section.group === 'worktrees' && section.count === 0) continue
    if (!searching || section.count > 0) visit(section)
  }

  return rows
}
