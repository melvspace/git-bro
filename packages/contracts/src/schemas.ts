import { Schema } from 'effect'

export const ChangeSchema = Schema.Struct({
  path: Schema.String,
  status: Schema.String,
  staged: Schema.Boolean,
})
export type Change = typeof ChangeSchema.Type

export const WorkingTreeSchema = Schema.Struct({
  staged: Schema.Array(ChangeSchema),
  unstaged: Schema.Array(ChangeSchema),
  hasConflicts: Schema.Boolean,
  count: Schema.Number,
})
export type WorkingTree = typeof WorkingTreeSchema.Type

export const CommitSchema = Schema.Struct({
  id: Schema.String,
  parents: Schema.Array(Schema.String),
  author: Schema.String,
  date: Schema.String,
  subject: Schema.String,
})
export type Commit = typeof CommitSchema.Type

export const LogPageSchema = Schema.Struct({
  commits: Schema.Array(CommitSchema),
  next: Schema.NullOr(Schema.Number),
})
export type LogPage = typeof LogPageSchema.Type

export const WorktreeSchema = Schema.Struct({
  path: Schema.String,
  head: Schema.String,
  ref: Schema.NullOr(Schema.String),
  locked: Schema.Boolean,
  prunable: Schema.Boolean,
  label: Schema.String,
})
export type Worktree = typeof WorktreeSchema.Type

export const TrackingInfoSchema = Schema.Struct({
  remote: Schema.String,
  branch: Schema.String,
})
export type TrackingInfo = typeof TrackingInfoSchema.Type

export const GitOperationSchema = Schema.Literal('rebase', 'merge', 'cherry-pick', 'revert')
export type GitOperation = typeof GitOperationSchema.Type

export const RepositorySnapshotSchema = Schema.Struct({
  root: Schema.String,
  branch: Schema.String,
  currentRef: Schema.NullOr(Schema.String),
  head: Schema.NullOr(Schema.String),
  firstPage: LogPageSchema,
  historyTips: Schema.Array(Schema.String),
  refs: Schema.Record({ key: Schema.String, value: Schema.String }),
  stashes: Schema.Record({ key: Schema.String, value: Schema.String }),
  tree: WorkingTreeSchema,
  operation: Schema.NullOr(GitOperationSchema),
  upstream: Schema.NullOr(Schema.String),
  tracking: Schema.Record({ key: Schema.String, value: TrackingInfoSchema }),
  ahead: Schema.Number,
  behind: Schema.Number,
  upstreamGone: Schema.Boolean,
  remotes: Schema.Array(Schema.String),
  worktrees: Schema.Array(WorktreeSchema),
  canIntegrate: Schema.Boolean,
})
export type RepositorySnapshot = typeof RepositorySnapshotSchema.Type

export const FileStatSchema = Schema.Struct({
  path: Schema.String,
  added: Schema.NullOr(Schema.Number),
  removed: Schema.NullOr(Schema.Number),
})
export type FileStat = typeof FileStatSchema.Type

export const CommitDetailsSchema = Schema.Struct({
  message: Schema.String,
  files: Schema.Array(FileStatSchema),
})
export type CommitDetails = typeof CommitDetailsSchema.Type

export const ResolutionSchema = Schema.Literal('current', 'incoming', 'both')
export type Resolution = typeof ResolutionSchema.Type

export const ConflictBlockSchema = Schema.Struct({
  start: Schema.Number,
  end: Schema.Number,
  line: Schema.Number,
  current: Schema.String,
  incoming: Schema.String,
  left: Schema.String,
  right: Schema.String,
})
export type ConflictBlock = typeof ConflictBlockSchema.Type

export const ConflictSessionSchema = Schema.Struct({
  path: Schema.String,
  text: Schema.String,
  blocks: Schema.Array(ConflictBlockSchema),
  entries: Schema.String,
  originalHash: Schema.String,
})
export type ConflictSession = typeof ConflictSessionSchema.Type

export const RevisionSchema = Schema.Struct({
  ref: Schema.NullOr(Schema.String),
  id: Schema.String,
  merge: Schema.Boolean,
  label: Schema.String,
  local: Schema.Boolean,
  remote: Schema.Boolean,
  tag: Schema.Boolean,
  current: Schema.Boolean,
})
export type Revision = typeof RevisionSchema.Type

export const RevisionOperationSchema = Schema.Literal(
  'merge',
  'squash',
  'rebase',
  'cherryPick',
  'push',
  'compare',
)
export type RevisionOperation = typeof RevisionOperationSchema.Type

export const PreferenceValueSchema = Schema.Union(Schema.Number, Schema.Array(Schema.String))
export type PreferenceValue = typeof PreferenceValueSchema.Type

export const PreferencesMapSchema = Schema.Record({
  key: Schema.String,
  value: PreferenceValueSchema,
})
export type PreferencesMap = typeof PreferencesMapSchema.Type

// --- RPC Request / Response Schemas ---

export const OpenRepoRequest = Schema.Struct({
  directory: Schema.String,
  limit: Schema.optional(Schema.Number),
})

export const CloneRepoRequest = Schema.Struct({
  remote: Schema.String,
  directory: Schema.String,
})

export const ResolveRepoRootRequest = Schema.Struct({
  directory: Schema.String,
})

export const LogPageRequest = Schema.Struct({
  root: Schema.String,
  offset: Schema.Number,
  limit: Schema.optional(Schema.Number),
  query: Schema.optional(Schema.String),
  revision: Schema.optional(Schema.NullOr(Schema.String)),
  tips: Schema.optional(Schema.NullOr(Schema.Array(Schema.String))),
  matchingRefs: Schema.optional(Schema.Array(Schema.String)),
})

export const CommitDetailsRequest = Schema.Struct({
  root: Schema.String,
  id: Schema.String,
})

export const WorkingDiffRequest = Schema.Struct({
  root: Schema.String,
  change: ChangeSchema,
})

export const CommitFileDiffRequest = Schema.Struct({
  root: Schema.String,
  commitId: Schema.String,
  path: Schema.String,
})

export const StashDiffRequest = Schema.Struct({
  root: Schema.String,
  stash: Schema.String,
})

export const CompareStatsRequest = Schema.Struct({
  root: Schema.String,
  targetId: Schema.String,
  sourceId: Schema.String,
})

export const CompareFileDiffRequest = Schema.Struct({
  root: Schema.String,
  targetId: Schema.String,
  sourceId: Schema.String,
  path: Schema.String,
})

export const StageFilesRequest = Schema.Struct({
  root: Schema.String,
  files: Schema.Array(ChangeSchema),
})

export const ApplyLinesRequest = Schema.Struct({
  root: Schema.String,
  original: Schema.String,
  selected: Schema.Array(Schema.Number),
  change: ChangeSchema,
})

export const ExecuteGitRequest = Schema.Struct({
  root: Schema.String,
  args: Schema.Array(Schema.String),
})

export const SwitchOrLocateRequest = Schema.Struct({
  root: Schema.String,
  ref: Schema.String,
})

export const PushBranchRequest = Schema.Struct({
  root: Schema.String,
  sourceRef: Schema.String,
  sourceId: Schema.String,
  remote: Schema.String,
  branch: Schema.String,
  track: Schema.Boolean,
})

export const RunRevisionActionRequest = Schema.Struct({
  root: Schema.String,
  sourceRef: Schema.NullOr(Schema.String),
  sourceId: Schema.String,
  sourceLabel: Schema.String,
  targetRef: Schema.NullOr(Schema.String),
  targetId: Schema.String,
  targetLabel: Schema.String,
  checkout: Schema.NullOr(Schema.String),
  expectedBranch: Schema.NullOr(Schema.String),
  canIntegrate: Schema.Boolean,
  command: Schema.Array(Schema.String),
})

export const ReadConflictRequest = Schema.Struct({
  root: Schema.String,
  change: ChangeSchema,
})

export const SaveConflictRequest = Schema.Struct({
  root: Schema.String,
  change: ChangeSchema,
  choices: Schema.Array(ResolutionSchema),
  entries: Schema.String,
  originalHash: Schema.String,
})

export const ResolveDroppedPathsRequest = Schema.Struct({
  paths: Schema.Array(Schema.String),
})

export const PathExistsRequest = Schema.Struct({
  path: Schema.String,
})

export const SavePreferenceRequest = Schema.Struct({
  key: Schema.String,
  value: PreferenceValueSchema,
})

export const DEFAULT_LOG_PAGE_SIZE = 500
export const MAX_DIFF_PREVIEW_BYTES = 4 * 1024 * 1024
export const MAX_CONFLICT_FILE_BYTES = 1024 * 1024
