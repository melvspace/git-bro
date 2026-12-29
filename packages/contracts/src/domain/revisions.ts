import type {
  Change,
  Commit,
  FileStat,
  RepositorySnapshot,
  Revision,
  RevisionOperation,
  WorkingTree,
  Worktree,
} from '../schemas.js'

const CONFLICT_CODES = new Set(['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU'])

export function parseWorkingTree(status: string): WorkingTree {
  const staged: Change[] = []
  const unstaged: Change[] = []
  let hasConflicts = false
  let count = 0
  let start = 0

  while (start < status.length) {
    const end = status.indexOf('\0', start)
    if (end < start + 4) {
      throw new Error('Incomplete git status record.')
    }

    const xy = status.slice(start, start + 2)
    const filePath = status.slice(start + 3, end)
    start = end + 1
    count++

    if (CONFLICT_CODES.has(xy)) {
      unstaged.push({ path: filePath, status: 'U', staged: false })
      hasConflicts = true
      continue
    }

    if (xy[0] !== ' ' && xy[0] !== '?') {
      staged.push({ path: filePath, status: xy[0]!, staged: true })
    }

    if (xy[1] !== ' ') {
      unstaged.push({ path: filePath, status: xy[1]!, staged: false })
    }
  }

  return { staged, unstaged, hasConflicts, count }
}

export function parseWorktrees(data: string): Worktree[] {
  const worktrees: Worktree[] = []

  for (const record of data.split('\0\0')) {
    if (!record.startsWith('worktree ')) continue

    const fields = new Map<string, string>()
    for (const field of record.split('\0')) {
      const i = field.indexOf(' ')
      if (i < 0) {
        fields.set(field, '')
      } else {
        fields.set(field.slice(0, i), field.slice(i + 1))
      }
    }

    if (fields.has('bare')) continue

    const wtPath = fields.get('worktree')!
    const head = fields.get('HEAD') ?? ''
    const ref = fields.get('branch') ?? null
    const basename = wtPath.split(/[\\/]/).filter(Boolean).pop() ?? wtPath
    const label = ref
      ? ref.replace(/^refs\/heads\//, '')
      : head.length === 0
        ? basename
        : `Detached ${head.slice(0, 8)}`

    worktrees.push({
      path: wtPath,
      head,
      ref,
      locked: fields.has('locked'),
      prunable: fields.has('prunable'),
      label,
    })
  }

  return worktrees
}

export function parseNumstat(output: string): FileStat[] {
  const stats: FileStat[] = []

  for (const record of output.split('\0')) {
    if (!record) continue

    const first = record.indexOf('\t')
    const second = record.indexOf('\t', first + 1)

    if (first < 1 || second < 0) {
      throw new Error('Invalid Git file statistics.')
    }

    const addedRaw = record.slice(0, first)
    const removedRaw = record.slice(first + 1, second)
    const added = /^\d+$/.test(addedRaw) ? Number.parseInt(addedRaw, 10) : null
    const removed = /^\d+$/.test(removedRaw) ? Number.parseInt(removedRaw, 10) : null

    stats.push({
      path: record.slice(second + 1),
      added,
      removed,
    })
  }

  return stats
}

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
