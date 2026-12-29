import type { Change, FileStat, WorkingTree, Worktree } from '../schemas/domain.js'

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
