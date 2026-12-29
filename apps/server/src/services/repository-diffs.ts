import { Effect } from 'effect'
import {
  GitError,
  parseNumstat,
  type Change,
  type CommitDetails,
  type FileStat,
} from '@git-bro/contracts'
import type { GitProcessServiceApi } from './git-process.js'

function showArgs(id: string): string[] {
  return [
    'show',
    '--format=',
    '--no-ext-diff',
    '--no-textconv',
    '--no-renames',
    '--diff-merges=first-parent',
    id,
  ]
}

function compareArgs(targetId: string, sourceId: string): string[] {
  return ['diff', '--no-ext-diff', '--no-textconv', '--no-renames', targetId, sourceId]
}

export function getWorkingDiff(git: GitProcessServiceApi, root: string, change: Change) {
  if (change.status === '?') {
    return git.run(root, ['diff', '--no-ext-diff', '--no-index', '--', '/dev/null', change.path], {
      allowed: new Set([0, 1]),
      preview: true,
    })
  }
  return git.run(
    root,
    [
      'diff',
      '--no-ext-diff',
      '--no-textconv',
      '--no-relative',
      '--src-prefix=a/',
      '--dst-prefix=b/',
      '--unified=3',
      '--no-renames',
      ...(change.staged ? ['--cached'] : []),
      '--',
      change.path,
    ],
    { preview: true },
  )
}

export function getCommitDetails(
  git: GitProcessServiceApi,
  root: string,
  id: string,
): Effect.Effect<CommitDetails, GitError> {
  return Effect.all(
    [
      git.run(root, ['show', '-s', '--format=%B', '--no-show-signature', id]),
      git.run(root, [...showArgs(id), '--numstat', '-z', '--']),
    ],
    { concurrency: 'unbounded' },
  ).pipe(
    Effect.flatMap(([message, numstat]) =>
      Effect.try({
        try: () => ({ message: message.trim(), files: parseNumstat(numstat) }),
        catch: (e) => new GitError({ message: e instanceof Error ? e.message : String(e) }),
      }),
    ),
  )
}

export function getCommitFileDiff(
  git: GitProcessServiceApi,
  root: string,
  commitId: string,
  filePath: string,
) {
  return git.run(root, [...showArgs(commitId), '--', filePath], { preview: true })
}

export function getStashDiff(git: GitProcessServiceApi, root: string, stash: string) {
  return git.run(root, ['stash', 'show', '--no-ext-diff', '-p', '-u', stash], { preview: true })
}

export function getCompareStats(
  git: GitProcessServiceApi,
  root: string,
  targetId: string,
  sourceId: string,
): Effect.Effect<FileStat[], GitError> {
  return git.run(root, [...compareArgs(targetId, sourceId), '--numstat', '-z', '--']).pipe(
    Effect.flatMap((out) =>
      Effect.try({
        try: () => parseNumstat(out),
        catch: (e) => new GitError({ message: e instanceof Error ? e.message : String(e) }),
      }),
    ),
  )
}

export function getCompareFileDiff(
  git: GitProcessServiceApi,
  root: string,
  targetId: string,
  sourceId: string,
  filePath: string,
) {
  return git.run(root, [...compareArgs(targetId, sourceId), '--', filePath], { preview: true })
}
