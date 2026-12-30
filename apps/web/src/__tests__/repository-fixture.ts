import type { RepositorySnapshot } from '@git3/contracts'

export function makeSnapshot(
  root: string,
  worktrees: Array<{ path: string; label: string }> = [],
): RepositorySnapshot {
  return {
    root,
    branch: 'main',
    currentRef: 'refs/heads/main',
    head: '11111111',
    firstPage: { commits: [], next: null },
    historyTips: [],
    refs: {},
    stashes: {},
    tree: { staged: [], unstaged: [], hasConflicts: false, count: 0 },
    operation: null,
    upstream: null,
    tracking: {},
    ahead: 0,
    behind: 0,
    upstreamGone: false,
    remotes: [],
    worktrees: worktrees.map((w) => ({
      path: w.path,
      head: '11111111',
      ref: `refs/heads/${w.label}`,
      locked: false,
      prunable: false,
      label: w.label,
    })),
    canIntegrate: true,
  }
}
