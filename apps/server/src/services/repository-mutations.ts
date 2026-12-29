import { Effect } from 'effect'
import { GitError, Patch, buildPushCommand, type Change, type Worktree } from '@git-bro/contracts'
import type { GitProcessServiceApi } from './git-process.js'
import { getWorkingDiff } from './repository-diffs.js'
import { listWorktrees, resolveRoot } from './repository-snapshot.js'

export interface PushBranchInput {
  readonly root: string
  readonly sourceRef: string
  readonly sourceId: string
  readonly remote: string
  readonly branch: string
  readonly track: boolean
}

export interface RunRevisionActionInput {
  readonly root: string
  readonly sourceRef: string | null
  readonly sourceId: string
  readonly sourceLabel: string
  readonly targetRef: string | null
  readonly targetId: string
  readonly targetLabel: string
  readonly checkout: string | null
  readonly expectedBranch: string | null
  readonly canIntegrate: boolean
  readonly command: readonly string[]
}

function checkTip(
  git: GitProcessServiceApi,
  root: string,
  ref: string | null,
  expectedId: string,
  label: string,
) {
  return Effect.gen(function* () {
    if (!ref) return
    const tip = yield* git.run(root, ['rev-parse', '--verify', `${ref}^{commit}`])
    if (tip.trim() !== expectedId) {
      return yield* Effect.fail(
        new GitError({ message: `${label} changed since it was loaded. Refresh and try again.` }),
      )
    }
  })
}

export function cloneRepository(git: GitProcessServiceApi, remote: string, directory: string) {
  return Effect.gen(function* () {
    yield* git.run(directory, ['clone', '--', remote, '.'])
    return yield* resolveRoot(git, directory)
  })
}

export function stageFiles(git: GitProcessServiceApi, root: string, files: readonly Change[]) {
  return Effect.gen(function* () {
    if (files.length === 0 || files.some((c) => c.staged !== files[0]!.staged)) {
      return yield* Effect.fail(
        new GitError({ message: 'Select files from one side of the index.' }),
      )
    }

    const isUnstaging = files[0]!.staged
    const args = [
      ...(isUnstaging ? ['reset', '-q'] : ['add']),
      '--pathspec-from-file=-',
      '--pathspec-file-nul',
    ]
    const input = files.map((c) => `${c.path}\0`).join('')
    return yield* git.run(root, args, { input })
  })
}

export function applySelectedLines(
  git: GitProcessServiceApi,
  root: string,
  original: string,
  selected: readonly number[],
  change: Change,
) {
  return Effect.gen(function* () {
    const currentDiff = yield* getWorkingDiff(git, root, change)
    if (currentDiff !== original) {
      return yield* Effect.fail(
        new GitError({
          message: 'The file or index changed. Reopen the diff and review your selection.',
        }),
      )
    }

    const reverse = change.staged
    const patchText = yield* Effect.try({
      try: () => new Patch(original).selection(new Set(selected), reverse),
      catch: (e) => new GitError({ message: e instanceof Error ? e.message : String(e) }),
    })

    return yield* git.run(
      root,
      ['apply', '--cached', ...(reverse ? ['--reverse'] : []), '--whitespace=nowarn', '-'],
      { input: patchText },
    )
  })
}

export function switchOrLocateBranch(
  git: GitProcessServiceApi,
  root: string,
  ref: string,
): Effect.Effect<Worktree | null, GitError> {
  return Effect.gen(function* () {
    const prefix = 'refs/heads/'
    if (!ref.startsWith(prefix)) {
      return yield* Effect.fail(new GitError({ message: 'Select a local branch.' }))
    }

    const findOwner = () =>
      listWorktrees(git, root).pipe(Effect.map((trees) => trees.find((wt) => wt.ref === ref) ?? null))

    const existing = yield* findOwner()
    if (existing) return existing

    const result = yield* Effect.either(
      git.run(root, ['switch', '--no-guess', '--', ref.slice(prefix.length)]),
    )

    if (result._tag === 'Left') {
      const checkout = yield* findOwner()
      if (checkout) return checkout
      return yield* Effect.fail(result.left)
    }

    return null
  })
}

export function pushBranch(git: GitProcessServiceApi, input: PushBranchInput) {
  return Effect.gen(function* () {
    const remotesRaw = yield* git.run(input.root, ['remote'])
    const remotes = remotesRaw.split(/\r?\n/).filter(Boolean)

    if (
      !input.sourceRef.startsWith('refs/heads/') ||
      !remotes.includes(input.remote) ||
      input.branch.length === 0 ||
      input.branch.startsWith('-')
    ) {
      return yield* Effect.fail(
        new GitError({ message: 'Choose a local branch and a valid remote destination.' }),
      )
    }

    const label = input.sourceRef.slice('refs/heads/'.length)
    yield* checkTip(git, input.root, input.sourceRef, input.sourceId, label)

    const validated = yield* git.run(input.root, ['check-ref-format', '--branch', input.branch])
    if (validated.trimEnd() !== input.branch) {
      return yield* Effect.fail(
        new GitError({ message: 'Enter the literal destination branch name.' }),
      )
    }

    const cmd = buildPushCommand(input.sourceRef, input.remote, input.branch, input.track)
    yield* git.run(input.root, cmd)
  })
}

export function runRevisionAction(
  git: GitProcessServiceApi,
  input: RunRevisionActionInput,
): Effect.Effect<Worktree | null, GitError> {
  return Effect.gen(function* () {
    if (
      input.command.length === 0 ||
      (input.sourceRef === input.targetRef && input.sourceId === input.targetId)
    ) {
      return yield* Effect.fail(new GitError({ message: 'No valid Git operation selected.' }))
    }

    yield* Effect.all(
      [
        checkTip(git, input.root, input.sourceRef, input.sourceId, input.sourceLabel),
        checkTip(git, input.root, input.targetRef, input.targetId, input.targetLabel),
      ],
      { concurrency: 'unbounded' },
    )

    if (input.checkout !== null) {
      const current = (yield* git.run(input.root, ['branch', '--show-current'])).trim()
      if (current !== (input.expectedBranch ?? '')) {
        return yield* Effect.fail(
          new GitError({ message: 'The current branch changed. Refresh before continuing.' }),
        )
      }

      const status = yield* git.run(input.root, ['status', '--porcelain', '-uno'])
      if (status.length > 0 || !input.canIntegrate) {
        return yield* Effect.fail(
          new GitError({
            message: 'Finish the current operation or commit or stash changes first.',
          }),
        )
      }

      if (input.checkout !== input.expectedBranch) {
        const owner = yield* switchOrLocateBranch(git, input.root, `refs/heads/${input.checkout}`)
        if (owner) return owner
      }
    }

    yield* git.run(input.root, input.command)
    return null
  })
}
