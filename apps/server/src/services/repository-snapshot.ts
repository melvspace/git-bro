import fs from 'node:fs/promises'
import path from 'node:path'
import { Effect } from 'effect'
import {
  DEFAULT_LOG_PAGE_SIZE,
  GitError,
  parseWorkingTree,
  parseWorktrees,
  type GitOperation,
  type RepositorySnapshot,
  type TrackingInfo,
  type Worktree,
} from '@git-bro/contracts'
import type { GitProcessServiceApi } from './git-process.js'

const OPERATION_MARKERS: ReadonlyArray<readonly [string, GitOperation]> = [
  ['rebase-merge', 'rebase'],
  ['rebase-apply', 'rebase'],
  ['MERGE_HEAD', 'merge'],
  ['CHERRY_PICK_HEAD', 'cherry-pick'],
  ['REVERT_HEAD', 'revert'],
]

export function resolveRoot(git: GitProcessServiceApi, directory: string) {
  return git
    .run(directory, ['rev-parse', '--show-toplevel'])
    .pipe(Effect.map((out) => out.replace(/\r?\n$/, '')))
}

export function listWorktrees(git: GitProcessServiceApi, root: string): Effect.Effect<Worktree[], GitError> {
  return git.run(root, ['worktree', 'list', '--porcelain', '-z']).pipe(Effect.map(parseWorktrees))
}

function detectOperation(gitDir: string) {
  return Effect.promise(async (): Promise<GitOperation | null> => {
    for (const [marker, op] of OPERATION_MARKERS) {
      try {
        await fs.stat(path.join(gitDir, marker))
        return op
      } catch {
        // Marker not present.
      }
    }
    return null
  })
}

export function openRepositorySnapshot(
  git: GitProcessServiceApi,
  directory: string,
  limit = DEFAULT_LOG_PAGE_SIZE,
): Effect.Effect<RepositorySnapshot, GitError> {
  return Effect.gen(function* () {
    const root = yield* resolveRoot(git, directory)

    const [refsRaw, headRaw, statusRaw, stashRaw, gitDirRaw, branchRaw, remotesRaw, worktrees] =
      yield* Effect.all(
        [
          git.run(root, [
            'for-each-ref',
            '--format=%(refname)%00%(objectname)%00%(*objectname)%00%(upstream:short)%00%(symref)%00%(HEAD)%00%(upstream:remotename)%00%(upstream:remoteref)',
            'refs/heads',
            'refs/remotes',
            'refs/tags',
          ]),
          git.run(root, ['rev-parse', '--verify', '--quiet', 'HEAD'], { allowed: new Set([0, 1]) }),
          git.run(root, ['status', '--porcelain=v1', '-uall', '-z', '--no-renames']),
          git.run(root, ['stash', 'list', '--format=%gd%x00%gs']),
          git.run(root, ['rev-parse', '--absolute-git-dir']),
          git.run(root, ['branch', '--show-current']),
          git.run(root, ['remote']),
          listWorktrees(git, root),
        ],
        { concurrency: 'unbounded' },
      )

    const refs: Record<string, string> = {}
    const tracking: Record<string, TrackingInfo> = {}
    let upstream: string | null = null

    for (const line of refsRaw.split(/\r?\n/)) {
      if (!line) continue
      const parts = line.split('\0')
      if (parts.length < 8 || parts[4]!.length > 0) continue

      const refName = parts[0]!
      refs[refName] = parts[2]!.length === 0 ? parts[1]! : parts[2]!

      if (parts[5] === '*' && parts[3]!.length > 0) {
        upstream = parts[3]!
      }
      if (parts[6]!.length > 0 && parts[7]!.startsWith('refs/heads/')) {
        tracking[refName] = {
          remote: parts[6]!,
          branch: parts[7]!.slice('refs/heads/'.length),
        }
      }
    }

    const head = headRaw.trim().length === 0 ? null : headRaw.trim()
    const tipSet = new Set<string>(Object.values(refs))
    if (head) tipSet.add(head)
    const historyTips = Array.from(tipSet)

    const [firstPage, divergence, operation] = yield* Effect.all(
      [
        git.readLogPage({ root, offset: 0, limit, tips: historyTips }),
        upstream
          ? git
              .run(root, ['rev-list', '--left-right', '--count', 'HEAD...@{upstream}', '--'], {
                allowed: new Set([0, 128]),
              })
              .pipe(
                Effect.map((raw) => {
                  const values = raw.trim().split('\t')
                  if (values.length === 2) {
                    return {
                      ahead: Number.parseInt(values[0]!, 10),
                      behind: Number.parseInt(values[1]!, 10),
                      upstreamGone: false,
                    }
                  }
                  return { ahead: 0, behind: 0, upstreamGone: true }
                }),
              )
          : Effect.succeed({ ahead: 0, behind: 0, upstreamGone: false }),
        detectOperation(gitDirRaw.trimEnd()),
      ],
      { concurrency: 'unbounded' },
    )

    const tree = yield* Effect.try({
      try: () => parseWorkingTree(statusRaw),
      catch: (e) => new GitError({ message: e instanceof Error ? e.message : String(e) }),
    })

    const stashes: Record<string, string> = {}
    for (const line of stashRaw.split(/\r?\n/)) {
      if (!line) continue
      const sep = line.indexOf('\0')
      if (sep > 0) stashes[line.slice(0, sep)] = line.slice(sep + 1)
    }

    const branchTrimmed = branchRaw.trim()
    const branch = branchTrimmed.length === 0 ? 'Detached HEAD' : branchTrimmed
    const currentRef = branch === 'Detached HEAD' ? null : `refs/heads/${branch}`
    const remotes = remotesRaw
      .split(/\r?\n/)
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)

    return {
      root,
      branch,
      currentRef,
      head,
      firstPage,
      historyTips,
      refs,
      stashes,
      tree,
      operation,
      upstream,
      tracking,
      ahead: divergence.ahead,
      behind: divergence.behind,
      upstreamGone: divergence.upstreamGone,
      remotes,
      worktrees,
      canIntegrate: operation === null && !tree.hasConflicts,
    }
  })
}
