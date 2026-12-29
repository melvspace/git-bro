import { Schema } from 'effect'
import { ChangeSchema, PreferenceValueSchema, ResolutionSchema } from './domain.js'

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
