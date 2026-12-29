import type {
  Commit,
  RepositorySnapshot,
  Revision,
  RevisionOperation,
  Worktree,
} from '../schemas/domain.js'

export function refRevision(repo: RepositorySnapshot, name: string): Revision {
  const id = repo.refs[name]
  if (!id) {
    throw new Error(`Unknown ref: ${name}`)
  }
  const local = name.startsWith('refs/heads/')
  return {
    ref: name,
    id,
    merge: false,
    label: name.split('/').slice(2).join('/'),
    local,
    remote: name.startsWith('refs/remotes/'),
    tag: name.startsWith('refs/tags/'),
    current: local && name === repo.currentRef,
  }
}

export function commitRevision(commit: Commit): Revision {
  return {
    ref: null,
    id: commit.id,
    merge: commit.parents.length > 1,
    label: commit.id.slice(0, 8),
    local: false,
    remote: false,
    tag: false,
    current: false,
  }
}

export function revisionAccepts(target: Revision, source: Revision): boolean {
  return source.ref !== target.ref || source.id !== target.id
}

export function buildPushCommand(
  sourceRef: string,
  remote: string,
  branch: string,
  track: boolean,
): string[] {
  return [
    'push',
    '--no-follow-tags',
    ...(track ? ['--set-upstream'] : []),
    '--',
    remote,
    `${sourceRef}:refs/heads/${branch}`,
  ]
}

export interface RevisionAction {
  readonly kind: RevisionOperation
  readonly source: Revision
  readonly target: Revision
  readonly title: string
  readonly description: string
  readonly checkout: string | null
  readonly command: readonly string[]
  readonly switches: boolean
}

export function getRevisionActions(
  repo: RepositorySnapshot,
  source: Revision,
  target: Revision,
): RevisionAction[] {
  if (!revisionAccepts(target, source)) return []

  const actions: RevisionAction[] = []
  const from = source.label
  const to = target.label
  const different = source.id !== target.id

  const add = (
    kind: RevisionOperation,
    title: string,
    description: string,
    options?: { checkout?: string; command?: readonly string[] },
  ) => {
    const checkout = options?.checkout ?? null
    actions.push({
      kind,
      source,
      target,
      title,
      description,
      checkout,
      command: options?.command ?? [],
      switches: checkout !== null && checkout !== repo.branch,
    })
  }

  if (source.local && target.remote && source.ref) {
    const remote = repo.remotes.find((name) => to.startsWith(`${name}/`))
    if (remote) {
      const branch = to.slice(remote.length + 1)
      add('push', `Push ${from} to ${to}`, 'Update this remote branch without force pushing.', {
        command: buildPushCommand(source.ref, remote, branch, false),
      })
    }
  }

  if (different && repo.canIntegrate) {
    if (target.local) {
      if (source.ref !== null) {
        add('merge', `Merge ${from} into ${to}`, `Bring the source history into ${to}.`, {
          checkout: to,
          command: ['merge', '--no-edit', source.ref],
        })
        add(
          'squash',
          `Squash ${from} into ${to}`,
          `Stage the combined changes on ${to} for review before committing.`,
          {
            checkout: to,
            command: ['merge', '--squash', source.ref],
          },
        )
      } else if (!source.merge) {
        add('cherryPick', `Cherry-pick ${from} onto ${to}`, `Copy this commit onto ${to}.`, {
          checkout: to,
          command: ['cherry-pick', source.id],
        })
      }
    }

    if (source.local || (source.remote && target.local)) {
      const moving = source.local ? source : target
      const base = source.local ? target : source
      add(
        'rebase',
        `Rebase ${moving.label} onto ${base.label}`,
        `Rewrite the commits on ${moving.label} using ${base.label} as their base.`,
        {
          checkout: moving.label,
          command: ['rebase', '--no-autostash', base.ref ?? base.id],
        },
      )
    }
  }

  add('compare', `Compare ${to} with ${from}`, `Review files changed from ${to} to ${from}.`)

  return actions
}

export function findWorktreeForRef(repo: RepositorySnapshot, ref: string): Worktree | undefined {
  return repo.worktrees.find((wt) => wt.ref === ref)
}

export function findTrackingBranches(repo: RepositorySnapshot, remoteRef: string): string[] {
  const matches: string[] = []
  for (const [localRef, info] of Object.entries(repo.tracking)) {
    if (`refs/remotes/${info.remote}/${info.branch}` === remoteRef) {
      matches.push(localRef)
    }
  }
  return matches
}
