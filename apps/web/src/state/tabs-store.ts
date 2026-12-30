import type { RepositorySnapshot, Worktree } from '@git3/contracts'
import { create } from 'zustand'
import { usePreferencesStore } from './preferences-store'

interface WorktreeLink {
  root: string
  label: string
}

interface TabSession {
  paths: string[]
  active: string | null
  links: ReadonlyMap<string, WorktreeLink>
  collapsed: ReadonlyMap<string, string>
}

interface TabsState extends TabSession {
  recent: string[]
  snapshots: Record<string, RepositorySnapshot>
  hydrate: () => void
  select: (path: string | null) => void
  close: (path: string) => void
  move: (fromIndex: number, toIndex: number) => void
  toggleGroup: (root: string) => void
  selectAdjacent: (delta: number) => void
  recordRecent: (path: string) => void
  removeRecent: (path: string) => void
  setSnapshot: (path: string, snapshot: RepositorySnapshot) => void
}

export function groupTabs({ paths, links }: Pick<TabSession, 'paths' | 'links'>) {
  const groups = new Map<string, string[]>()

  for (const path of paths) {
    const root = links.get(path)?.root ?? path
    const members = groups.get(root) ?? []

    if (path === root) members.unshift(path)
    else members.push(path)

    groups.set(root, members)
  }

  return groups
}

function organize(session: TabSession): TabSession {
  const { active, links } = session
  const paths: string[] = []
  const collapsed = new Map<string, string>()

  for (const [root, members] of groupTabs(session)) {
    paths.push(...members)
    const previous = session.collapsed.get(root)

    if (!previous || members.length < 2) continue

    const selected = active && members.includes(active) ? active : previous
    collapsed.set(root, members.includes(selected) ? selected : members[0]!)
  }

  return { paths, active, links, collapsed }
}

function restoreSession(): TabSession {
  const { getStrings } = usePreferencesStore.getState()
  const [selected, ...saved] = getStrings('session')
  const absolute = (path: string) => /^(?:\/|[a-z]:[\\/]|\\\\)/i.test(path)
  const open = new Set(saved.filter(absolute))
  const active = selected && open.has(selected) ? selected : null
  const links = new Map<string, WorktreeLink>()
  const entries = getStrings('worktreeTabs')

  for (let i = 0; i + 2 < entries.length; i += 3) {
    const path = entries[i]!
    const root = entries[i + 1]!
    const label = entries[i + 2]!

    if (open.has(path) && absolute(root) && root !== path && label) {
      links.set(path, { root, label })
    }
  }

  const collapsed = new Map<string, string>()

  for (const path of getStrings('collapsedTabs')) {
    if (open.has(path)) collapsed.set(links.get(path)?.root ?? path, path)
  }

  return organize({ paths: [...open], active, links, collapsed })
}

function persistSession({ paths, active, links, collapsed }: TabSession) {
  const { getStrings, save } = usePreferencesStore.getState()

  const store = (key: string, values: string[]) => {
    const saved = getStrings(key)

    if (saved.length !== values.length || saved.some((v, i) => v !== values[i])) {
      save(key, values)
    }
  }

  store('session', [active ?? '', ...paths])
  store('collapsedTabs', [...collapsed.values()])
  store(
    'worktreeTabs',
    paths.flatMap((path) => {
      const link = links.get(path)

      return link ? [path, link.root, link.label] : []
    }),
  )
}

// Git lists the main checkout first, even when queried from a linked worktree.
function updateLinks(
  previous: TabSession['links'],
  trees: readonly Worktree[],
) {
  const root = trees[0]?.path

  if (!root) return previous

  const links = new Map(previous)

  for (const [path, link] of previous) {
    if (link.root === root || path === root) links.delete(path)
  }

  for (const { path, label } of trees.slice(1)) {
    links.set(path, { root, label })
  }

  return links
}

export const useTabsStore = create<TabsState>((set, get) => {
  const update = (changes: Partial<TabSession & Pick<TabsState, 'snapshots'>>) => {
    const session = organize({ ...get(), ...changes })
    set({ ...changes, ...session })
    persistSession(session)
  }

  return {
    paths: [],
    active: null,
    links: new Map(),
    collapsed: new Map(),
    recent: [],
    snapshots: {},

    hydrate: () => {
      const recent = usePreferencesStore.getState().getStrings('recent')
      set({ ...restoreSession(), recent, snapshots: {} })
    },

    select: (path) => {
      const { paths } = get()
      const next = path && !paths.includes(path) ? [...paths, path] : paths
      update({ paths: next, active: path })
    },

    close: (path) => {
      const state = get()
      const index = state.paths.indexOf(path)

      if (index < 0) return

      const paths = state.paths.filter((p) => p !== path)
      const snapshots = { ...state.snapshots }
      delete snapshots[path]
      let active = state.active

      if (active === path) {
        const root = state.links.get(path)?.root ?? path
        const siblings = groupTabs({ paths, links: state.links }).get(root)
        const next = paths[index]

        active = next && siblings?.includes(next)
          ? next
          : siblings?.at(-1) ?? next ?? paths.at(-1) ?? null
      }

      update({ paths, active, snapshots })
    },

    move: (from, to) => {
      const state = get()
      const source = state.paths[from]
      const target = state.paths[to]

      if (!source || !target || source === target) return

      const fromRoot = state.links.get(source)?.root ?? source
      const toRoot = state.links.get(target)?.root ?? target

      if (fromRoot === toRoot) {
        const paths = [...state.paths]
        paths.splice(from, 1)
        paths.splice(
          to,
          0,
          source,
        )
        update({ paths })

        return
      }

      const groups = groupTabs(state)
      const roots = [...groups.keys()]
      const destination = roots.indexOf(toRoot)
      roots.splice(roots.indexOf(fromRoot), 1)
      roots.splice(
        destination,
        0,
        fromRoot,
      )
      update({ paths: roots.flatMap((root) => groups.get(root)!) })
    },

    toggleGroup: (root) => {
      const state = get()
      const first = groupTabs(state).get(root)?.[0]

      if (!first) return

      const collapsed = new Map(state.collapsed)

      if (!collapsed.delete(root)) collapsed.set(root, first)

      update({ collapsed })
    },

    selectAdjacent: (delta) => {
      const { paths, active, select } = get()

      if (paths.length === 0) return

      const index = active === null ? (delta > 0 ? -1 : 0) : paths.indexOf(active)
      const next = (index + delta) % paths.length
      select(paths.at(next) ?? null)
    },

    recordRecent: (path) => {
      const recent = [path, ...get().recent.filter((s) => s !== path).slice(0, 11)]
      set({ recent })
      usePreferencesStore.getState().save('recent', recent)
    },

    removeRecent: (path) => {
      const recent = get().recent.filter((s) => s !== path)
      set({ recent })
      usePreferencesStore.getState().save('recent', recent)
    },

    setSnapshot: (path, snapshot) => {
      const { active, paths, links, snapshots } = get()

      if (!paths.includes(path)) return

      const current = active && active !== path ? snapshots[active] : undefined
      const trees = current && current.worktrees[0]?.path === snapshot.worktrees[0]?.path
        ? current.worktrees
        : snapshot.worktrees

      update({
        snapshots: { ...snapshots, [path]: snapshot },
        links: updateLinks(links, trees),
      })
    },
  }
})
