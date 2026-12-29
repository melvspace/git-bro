import type {
  Change,
  CommitDetails,
  ConflictSession,
  FileStat,
  LogPage,
  PreferencesMap,
  PreferenceValue,
  RepositorySnapshot,
  Resolution,
  Worktree,
} from '@git-bro/contracts'
import { loadBootstrap } from './bridge'

export class ApiError extends Error {
  readonly tag: string

  constructor(tag: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.tag = tag
  }
}

async function callRpc<T>(method: string, body: unknown = {}): Promise<T> {
  const { serverUrl, token } = await loadBootstrap()
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers['x-git-bro-token'] = token

  const res = await fetch(`${serverUrl}/api/${method}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })

  const json = (await res.json()) as { ok?: boolean; data?: T; tag?: string; message?: string }
  if (!res.ok || !json.ok) {
    throw new ApiError(json.tag ?? `HTTP_${res.status}`, json.message ?? 'Request failed')
  }
  return json.data as T
}

export const api = {
  openRepo: (directory: string, limit?: number) =>
    callRpc<RepositorySnapshot>('repo.open', { directory, ...(limit ? { limit } : {}) }),

  resolveRoot: (directory: string) => callRpc<string>('repo.resolveRoot', { directory }),

  cloneRepo: (remote: string, directory: string) =>
    callRpc<string>('repo.clone', { remote, directory }),

  logPage: (req: {
    root: string
    offset: number
    limit?: number
    query?: string
    revision?: string | null
    tips?: readonly string[] | null
    matchingRefs?: readonly string[]
  }) => callRpc<LogPage>('repo.logPage', req),

  commitDetails: (root: string, id: string) =>
    callRpc<CommitDetails>('repo.commitDetails', { root, id }),

  workingDiff: (root: string, change: Change) =>
    callRpc<string>('repo.workingDiff', { root, change }),

  commitFileDiff: (root: string, commitId: string, path: string) =>
    callRpc<string>('repo.commitFileDiff', { root, commitId, path }),

  stashDiff: (root: string, stash: string) =>
    callRpc<string>('repo.stashDiff', { root, stash }),

  compareStats: (root: string, targetId: string, sourceId: string) =>
    callRpc<FileStat[]>('repo.compareStats', { root, targetId, sourceId }),

  compareFileDiff: (root: string, targetId: string, sourceId: string, path: string) =>
    callRpc<string>('repo.compareFileDiff', { root, targetId, sourceId, path }),

  stageFiles: (root: string, files: readonly Change[]) =>
    callRpc<string>('repo.stageFiles', { root, files }),

  applyLines: (root: string, original: string, selected: readonly number[], change: Change) =>
    callRpc<string>('repo.applyLines', { root, original, selected, change }),

  executeGit: (root: string, args: readonly string[]) =>
    callRpc<string>('repo.execute', { root, args }),

  switchOrLocate: (root: string, ref: string) =>
    callRpc<Worktree | null>('repo.switchOrLocate', { root, ref }),

  pushBranch: (req: {
    root: string
    sourceRef: string
    sourceId: string
    remote: string
    branch: string
    track: boolean
  }) => callRpc<void>('repo.pushBranch', req),

  runRevisionAction: (req: {
    root: string
    sourceRef: string | null
    sourceId: string
    sourceLabel: string
    targetRef: string | null
    targetId: string
    targetLabel: string
    checkout: string | null
    expectedBranch: string | null
    canIntegrate: boolean
    command: readonly string[]
  }) => callRpc<Worktree | null>('repo.runRevisionAction', req),

  readConflict: (root: string, change: Change) =>
    callRpc<ConflictSession | null>('conflict.read', { root, change }),

  saveConflict: (req: {
    root: string
    change: Change
    choices: readonly Resolution[]
    entries: string
    originalHash: string
  }) => callRpc<void>('conflict.save', req),

  resolveDroppedPaths: (paths: readonly string[]) =>
    callRpc<string[]>('fs.resolveDroppedPaths', { paths }),

  pathExists: (path: string) => callRpc<boolean>('fs.pathExists', { path }),

  getPreferences: () => callRpc<PreferencesMap>('prefs.getAll'),

  savePreference: (key: string, value: PreferenceValue) =>
    callRpc<PreferencesMap>('prefs.save', { key, value }),
}
