import { Context, Effect, Layer } from 'effect'
import type {
  Change,
  CommitDetails,
  FileStat,
  GitError,
  LogPage,
  RepositorySnapshot,
  Worktree,
} from '@git-bro/contracts'
import { GitProcessService, type GitLogOptions } from './git-process.js'
import * as diffs from './repository-diffs.js'
import * as mutations from './repository-mutations.js'
import * as snapshot from './repository-snapshot.js'

export type { PushBranchInput, RunRevisionActionInput } from './repository-mutations.js'

export interface RepositoryServiceApi {
  readonly resolveRoot: (directory: string) => Effect.Effect<string, GitError>
  readonly clone: (remote: string, directory: string) => Effect.Effect<string, GitError>
  readonly open: (directory: string, limit?: number) => Effect.Effect<RepositorySnapshot, GitError>
  readonly getLogPage: (options: GitLogOptions) => Effect.Effect<LogPage, GitError>
  readonly getCommitDetails: (root: string, id: string) => Effect.Effect<CommitDetails, GitError>
  readonly getWorkingDiff: (root: string, change: Change) => Effect.Effect<string, GitError>
  readonly getCommitFileDiff: (
    root: string,
    commitId: string,
    filePath: string,
  ) => Effect.Effect<string, GitError>
  readonly getStashDiff: (root: string, stash: string) => Effect.Effect<string, GitError>
  readonly getCompareStats: (
    root: string,
    targetId: string,
    sourceId: string,
  ) => Effect.Effect<FileStat[], GitError>
  readonly getCompareFileDiff: (
    root: string,
    targetId: string,
    sourceId: string,
    filePath: string,
  ) => Effect.Effect<string, GitError>
  readonly stageFiles: (root: string, files: readonly Change[]) => Effect.Effect<string, GitError>
  readonly applyLines: (
    root: string,
    original: string,
    selected: readonly number[],
    change: Change,
  ) => Effect.Effect<string, GitError>
  readonly execute: (root: string, args: readonly string[]) => Effect.Effect<string, GitError>
  readonly switchOrLocate: (root: string, ref: string) => Effect.Effect<Worktree | null, GitError>
  readonly pushBranch: (input: mutations.PushBranchInput) => Effect.Effect<void, GitError>
  readonly runRevisionAction: (
    input: mutations.RunRevisionActionInput,
  ) => Effect.Effect<Worktree | null, GitError>
}

export class RepositoryService extends Context.Tag('RepositoryService')<
  RepositoryService,
  RepositoryServiceApi
>() {}

export const RepositoryServiceLive = Layer.effect(
  RepositoryService,
  Effect.map(GitProcessService, (git) => ({
    resolveRoot: (dir) => snapshot.resolveRoot(git, dir),
    clone: (remote, dir) => mutations.cloneRepository(git, remote, dir),
    open: (dir, limit) => snapshot.openRepositorySnapshot(git, dir, limit),
    getLogPage: git.readLogPage,
    getCommitDetails: (root, id) => diffs.getCommitDetails(git, root, id),
    getWorkingDiff: (root, change) => diffs.getWorkingDiff(git, root, change),
    getCommitFileDiff: (root, commitId, filePath) =>
      diffs.getCommitFileDiff(git, root, commitId, filePath),
    getStashDiff: (root, stash) => diffs.getStashDiff(git, root, stash),
    getCompareStats: (root, targetId, sourceId) =>
      diffs.getCompareStats(git, root, targetId, sourceId),
    getCompareFileDiff: (root, targetId, sourceId, filePath) =>
      diffs.getCompareFileDiff(git, root, targetId, sourceId, filePath),
    stageFiles: (root, files) => mutations.stageFiles(git, root, files),
    applyLines: (root, original, selected, change) =>
      mutations.applySelectedLines(git, root, original, selected, change),
    execute: (root, args) => git.run(root, args),
    switchOrLocate: (root, ref) => mutations.switchOrLocateBranch(git, root, ref),
    pushBranch: (input) => mutations.pushBranch(git, input),
    runRevisionAction: (input) => mutations.runRevisionAction(git, input),
  })),
)
