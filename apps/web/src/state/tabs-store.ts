import { create } from 'zustand'
import type { RepositorySnapshot } from '@git-bro/contracts'
import { usePreferencesStore } from './preferences-store'

interface TabsState {
  paths: string[]
  active: string | null
  recent: string[]
  snapshots: Record<string, RepositorySnapshot>
  hydrate: (savedSession: string[], savedRecent: string[]) => void
  select: (path: string | null) => void
  close: (path: string) => void
  move: (fromIndex: number, toIndex: number) => void
  selectAdjacent: (delta: number) => void
  recordRecent: (path: string) => void
  removeRecent: (path: string) => void
  setSnapshot: (path: string, snapshot: RepositorySnapshot) => void
}

function persistSession(active: string | null, paths: string[]) {
  usePreferencesStore.getState().save('session', [active ?? '', ...paths])
}

export const useTabsStore = create<TabsState>((set, get) => ({
  paths: [],
  active: null,
  recent: [],
  snapshots: {},

  hydrate: (savedSession, savedRecent) => {
    const uniquePaths = Array.from(new Set(savedSession.slice(1).filter((p) => p.length > 0)))
    const candidateActive = savedSession[0] || null
    const active = candidateActive && uniquePaths.includes(candidateActive) ? candidateActive : null
    set({ paths: uniquePaths, active, recent: savedRecent })
  },

  select: (path) => {
    const { paths } = get()
    const nextPaths = path && !paths.includes(path) ? [...paths, path] : paths
    set({ paths: nextPaths, active: path })
    persistSession(path, nextPaths)
  },

  close: (path) => {
    const { paths, active, snapshots } = get()
    const index = paths.indexOf(path)
    if (index < 0) return

    const nextPaths = paths.filter((p) => p !== path)
    let nextActive = active
    if (active === path) {
      nextActive = nextPaths[index] ?? nextPaths[nextPaths.length - 1] ?? null
    }
    const nextSnapshots = { ...snapshots }
    delete nextSnapshots[path]
    set({ paths: nextPaths, active: nextActive, snapshots: nextSnapshots })
    persistSession(nextActive, nextPaths)
  },

  move: (fromIndex, toIndex) => {
    const { paths, active } = get()
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= paths.length ||
      toIndex >= paths.length
    ) {
      return
    }
    const next = [...paths]
    const [moved] = next.splice(fromIndex, 1)
    if (!moved) return
    next.splice(toIndex, 0, moved)
    set({ paths: next })
    persistSession(active, next)
  },

  selectAdjacent: (delta) => {
    const { paths, active, select } = get()
    if (paths.length === 0) return
    const index = active === null ? (delta > 0 ? -1 : 0) : paths.indexOf(active)
    const nextIndex = (((index + delta) % paths.length) + paths.length) % paths.length
    select(paths[nextIndex] ?? null)
  },

  recordRecent: (path) => {
    const next = [path, ...get().recent.filter((s) => s !== path).slice(0, 11)]
    set({ recent: next })
    usePreferencesStore.getState().save('recent', next)
  },

  removeRecent: (path) => {
    const next = get().recent.filter((s) => s !== path)
    set({ recent: next })
    usePreferencesStore.getState().save('recent', next)
  },

  setSnapshot: (path, snapshot) => {
    set((state) => ({
      snapshots: { ...state.snapshots, [path]: snapshot },
    }))
  },
}))

export function computeTabLabels(
  paths: readonly string[],
  active: string | null,
  snapshots: Readonly<Record<string, RepositorySnapshot>>,
): Record<string, string> {
  const labels: Record<string, string> = {}
  const ordered = [
    ...paths.filter((p) => p !== active),
    ...(active && paths.includes(active) ? [active] : []),
  ]
  for (const repoPath of ordered) {
    const snap = snapshots[repoPath]
    if (!snap) continue
    for (const wt of snap.worktrees.slice(1)) {
      labels[wt.path] = wt.label
    }
  }
  return labels
}
