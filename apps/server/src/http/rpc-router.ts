import { Effect, Schema } from 'effect'
import {
  ApplyLinesRequest,
  CloneRepoRequest,
  CommitDetailsRequest,
  CommitFileDiffRequest,
  CompareFileDiffRequest,
  CompareStatsRequest,
  ConflictError,
  ExecuteGitRequest,
  GitError,
  LogPageRequest,
  OpenRepoRequest,
  PathExistsRequest,
  PushBranchRequest,
  ReadConflictRequest,
  ResolveDroppedPathsRequest,
  ResolveRepoRootRequest,
  RunRevisionActionRequest,
  SaveConflictRequest,
  SavePreferenceRequest,
  StageFilesRequest,
  StashDiffRequest,
  SwitchOrLocateRequest,
  ValidationError,
  WorkingDiffRequest,
} from '@git-bro/contracts'
import { ConflictService } from '../services/conflict.js'
import { FilesystemService } from '../services/filesystem.js'
import { PreferencesService } from '../services/preferences.js'
import { RepositoryService } from '../services/repository.js'

export type AppServices =
  | RepositoryService
  | ConflictService
  | PreferencesService
  | FilesystemService

export type RpcError = GitError | ConflictError | ValidationError

function decode<A, I>(schema: Schema.Schema<A, I>, raw: unknown) {
  return Schema.decodeUnknown(schema)(raw).pipe(
    Effect.mapError((err) => new ValidationError({ message: err.message })),
  )
}

export function dispatchRpc(
  method: string,
  body: unknown,
): Effect.Effect<unknown, RpcError, AppServices> {
  switch (method) {
    case 'repo.open':
      return decode(OpenRepoRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(RepositoryService, (s) => s.open(req.directory, req.limit)),
        ),
      )
    case 'repo.resolveRoot':
      return decode(ResolveRepoRootRequest, body).pipe(
        Effect.flatMap((req) => Effect.flatMap(RepositoryService, (s) => s.resolveRoot(req.directory))),
      )
    case 'repo.clone':
      return decode(CloneRepoRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(RepositoryService, (s) => s.clone(req.remote, req.directory)),
        ),
      )
    case 'repo.logPage':
      return decode(LogPageRequest, body).pipe(
        Effect.flatMap((req) => Effect.flatMap(RepositoryService, (s) => s.getLogPage(req))),
      )
    case 'repo.commitDetails':
      return decode(CommitDetailsRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(RepositoryService, (s) => s.getCommitDetails(req.root, req.id)),
        ),
      )
    case 'repo.workingDiff':
      return decode(WorkingDiffRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(RepositoryService, (s) => s.getWorkingDiff(req.root, req.change)),
        ),
      )
    case 'repo.commitFileDiff':
      return decode(CommitFileDiffRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(RepositoryService, (s) =>
            s.getCommitFileDiff(req.root, req.commitId, req.path),
          ),
        ),
      )
    case 'repo.stashDiff':
      return decode(StashDiffRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(RepositoryService, (s) => s.getStashDiff(req.root, req.stash)),
        ),
      )
    case 'repo.compareStats':
      return decode(CompareStatsRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(RepositoryService, (s) =>
            s.getCompareStats(req.root, req.targetId, req.sourceId),
          ),
        ),
      )
    case 'repo.compareFileDiff':
      return decode(CompareFileDiffRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(RepositoryService, (s) =>
            s.getCompareFileDiff(req.root, req.targetId, req.sourceId, req.path),
          ),
        ),
      )
    case 'repo.stageFiles':
      return decode(StageFilesRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(RepositoryService, (s) => s.stageFiles(req.root, req.files)),
        ),
      )
    case 'repo.applyLines':
      return decode(ApplyLinesRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(RepositoryService, (s) =>
            s.applyLines(req.root, req.original, req.selected, req.change),
          ),
        ),
      )
    case 'repo.execute':
      return decode(ExecuteGitRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(RepositoryService, (s) => s.execute(req.root, req.args)),
        ),
      )
    case 'repo.switchOrLocate':
      return decode(SwitchOrLocateRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(RepositoryService, (s) => s.switchOrLocate(req.root, req.ref)),
        ),
      )
    case 'repo.pushBranch':
      return decode(PushBranchRequest, body).pipe(
        Effect.flatMap((req) => Effect.flatMap(RepositoryService, (s) => s.pushBranch(req))),
      )
    case 'repo.runRevisionAction':
      return decode(RunRevisionActionRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(RepositoryService, (s) => s.runRevisionAction(req)),
        ),
      )
    case 'conflict.read':
      return decode(ReadConflictRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(ConflictService, (s) => s.read(req.root, req.change)),
        ),
      )
    case 'conflict.save':
      return decode(SaveConflictRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(ConflictService, (s) =>
            s.save(req.root, req.change, req.choices, req.entries, req.originalHash),
          ),
        ),
      )
    case 'fs.resolveDroppedPaths':
      return decode(ResolveDroppedPathsRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(FilesystemService, (s) => s.resolveDroppedPaths(req.paths)),
        ),
      )
    case 'fs.pathExists':
      return decode(PathExistsRequest, body).pipe(
        Effect.flatMap((req) => Effect.flatMap(FilesystemService, (s) => s.pathExists(req.path))),
      )
    case 'prefs.getAll':
      return Effect.flatMap(PreferencesService, (s) => s.getAll())
    case 'prefs.save':
      return decode(SavePreferenceRequest, body).pipe(
        Effect.flatMap((req) =>
          Effect.flatMap(PreferencesService, (s) => s.save(req.key, req.value)),
        ),
      )
    default:
      return Effect.fail(new ValidationError({ message: `Unknown RPC method: ${method}` }))
  }
}
