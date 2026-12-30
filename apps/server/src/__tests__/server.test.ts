import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  Patch,
  type ConflictSession,
  type LogPage,
  type RepositorySnapshot,
} from '@git3/contracts'
import { startServer, type RunningServer } from '../index.js'

function git(cwd: string, ...args: string[]): string {
  return runGit(cwd, args)
}

function runGit(cwd: string, args: string[], env: NodeJS.ProcessEnv = {}): string {
  return execFileSync(
    'git',
    args,
    {
      cwd,
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: 'Test Author',
        GIT_AUTHOR_EMAIL: 'test@example.com',
        GIT_COMMITTER_NAME: 'Test Author',
        GIT_COMMITTER_EMAIL: 'test@example.com',
        ...env,
      },
    },
  )
}

describe('GIT3 Effect server integration', () => {
  let tmpRoot: string
  let repoDir: string
  let worktreeDir: string
  let server: RunningServer

  async function rpc<T>(method: string, body: unknown = {}): Promise<T> {
    const res = await fetch(`${server.url}/api/${method}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-git3-token': server.token ?? '',
      },
      body: JSON.stringify(body),
    })
    const json = (await res.json()) as { ok?: boolean; data?: T; tag?: string; message?: string }
    if (!res.ok || !json.ok) {
      throw new Error(`${json.tag ?? res.status}: ${json.message ?? 'RPC failed'}`)
    }
    return json.data as T
  }

  beforeAll(async () => {
    const baseTmp = path.join(os.tmpdir(), 'antigravity')
    await fs.mkdir(baseTmp, { recursive: true })
    tmpRoot = await fs.mkdtemp(path.join(baseTmp, 'git3-server-'))
    repoDir = path.join(tmpRoot, 'repo')
    worktreeDir = path.join(tmpRoot, 'wt-feat')
    await fs.mkdir(repoDir)

    git(repoDir, 'init', '-b', 'main')
    await fs.writeFile(path.join(repoDir, 'notes.txt'), 'line 1\nline 2\nline 3\nline 4\n')
    git(repoDir, 'add', 'notes.txt')
    git(repoDir, 'commit', '-m', 'Initial commit')

    git(repoDir, 'branch', 'feature/wt')
    git(repoDir, 'worktree', 'add', worktreeDir, 'feature/wt')

    server = await startServer({
      dataDir: path.join(tmpRoot, 'prefs'),
      token: 'test-secret',
    })
  })

  afterAll(async () => {
    await server.close()
    await fs.rm(tmpRoot, { recursive: true, force: true })
  })

  it('opens repository snapshot and lists worktrees', async () => {
    const snap = await rpc<RepositorySnapshot>('repo.open', { directory: repoDir })
    expect(snap.branch).toBe('main')
    expect(snap.firstPage.commits).toHaveLength(1)
    expect(snap.worktrees).toHaveLength(2)
    expect(snap.refs['refs/heads/main']).toBeTruthy()
    expect(snap.refs['refs/heads/feature/wt']).toBeTruthy()
  })

  it('interleaves branches by commit time across pages, searches and ref history', async () => {
    const root = path.join(tmpRoot, 'dated-history')
    await fs.mkdir(root)
    runGit(root, ['init', '-b', 'main'])
    const tree = git(root, 'write-tree').trim()

    // Choose local times but give Git different source time zones.
    const timestamp = (time: string) => Date.parse(`2026-12-${time}:00`) / 1000

    const commit = (
      subject: string,
      time: string,
      parent?: string,
      authored = time,
    ) => runGit(
      root,
      ['commit-tree', tree, '-m', subject, ...(parent ? ['-p', parent] : [])],
      {
        GIT_AUTHOR_DATE: `${timestamp(authored)} +0000`,
        GIT_COMMITTER_DATE: `${timestamp(time)} +1400`,
      },
    ).trim()

    const base = commit('Initial', '01T12:00')
    const main = commit(
      'Android update',
      '29T12:00',
      base,
    )
    const rebased = commit(
      'Rebased update',
      '30T21:00',
      main,
      '05T12:00',
    )
    const other = commit(
      'iOS earlier',
      '28T12:00',
      base,
    )
    const remote = commit(
      'iOS update',
      '30T09:00',
      other,
    )
    runGit(root, ['update-ref', 'refs/heads/main', rebased])
    runGit(root, ['update-ref', 'refs/remotes/origin/ios', remote])

    const snapshot = await rpc<RepositorySnapshot>(
      'repo.open',
      { directory: root, limit: 2 },
    )
    const { firstPage, historyTips: tips } = snapshot
    const rest = await rpc<LogPage>(
      'repo.logPage',
      { root, tips, offset: firstPage.next },
    )
    const commits = [...firstPage.commits, ...rest.commits]

    expect(firstPage.next).toBe(2)
    expect(rest.next).toBeNull()
    expect(commits.map((item) => item.id)).toEqual([rebased, remote, main, other, base])
    expect(commits.map((item) => item.date)).toEqual([
      '2026-12-30',
      '2026-12-30',
      '2026-12-29',
      '2026-12-28',
      '2026-12-01',
    ])
    expect(commits[0]).toMatchObject({ authoredDate: '2026-12-05' })

    const matches = await rpc<LogPage>(
      'repo.logPage',
      { root, tips, query: 'update', offset: 0 },
    )
    const branch = await rpc<LogPage>(
      'repo.logPage',
      { root, revision: rebased, offset: 0 },
    )

    expect(matches.commits.map((item) => item.id)).toEqual([rebased, remote, main])
    expect(branch.commits.map((item) => item.id)).toEqual([rebased, main, base])
    expect(branch.commits[0]?.date).toBe('2026-12-30')
  })

  it('locates occupied worktree instead of double-checking out branch', async () => {
    const owner = await rpc<{ path: string; label: string } | null>('repo.switchOrLocate', {
      root: repoDir,
      ref: 'refs/heads/feature/wt',
    })
    expect(owner?.path).toBe(await fs.realpath(worktreeDir))
    expect(owner?.label).toBe('feature/wt')
  })

  it('supports partial line staging and commit details', async () => {
    await fs.writeFile(path.join(repoDir, 'notes.txt'), 'line 1\nline 2 edited\nline 3\nline 4 edited\n')
    const change = { path: 'notes.txt', status: 'M', staged: false }
    const diff = await rpc<string>('repo.workingDiff', { root: repoDir, change })
    const patch = new Patch(diff)
    const firstHunk = Array.from(patch.hunks.values())[0]!
    expect(firstHunk.changes.length).toBeGreaterThanOrEqual(2)

    // Stage only the first two lines (old line 2 -> new line 2 edited)
    await rpc('repo.applyLines', {
      root: repoDir,
      original: diff,
      selected: firstHunk.changes.slice(0, 2),
      change,
    })

    const snap = await rpc<RepositorySnapshot>('repo.open', { directory: repoDir })
    expect(snap.tree.staged).toHaveLength(1)
    expect(snap.tree.unstaged).toHaveLength(1)

    await rpc('repo.execute', { root: repoDir, args: ['commit', '-m', 'Partial edit'] })
    const afterCommit = await rpc<RepositorySnapshot>('repo.open', { directory: repoDir })
    const headId = afterCommit.head!
    const details = await rpc<{ message: string; files: Array<{ path: string }> }>(
      'repo.commitDetails',
      { root: repoDir, id: headId },
    )
    expect(details.message).toBe('Partial edit')
    expect(details.files[0]?.path).toBe('notes.txt')

    // Clean up remaining working edit
    await rpc('repo.execute', { root: repoDir, args: ['checkout', '--', 'notes.txt'] })
  })

  it('stashes and restores untracked files alongside tracked changes', async () => {
    const root = worktreeDir
    const file = path.join(root, 'new [1].txt')
    const tracked = path.join(root, 'notes.txt')
    await fs.writeFile(file, 'draft\n')
    await fs.appendFile(tracked, 'added line\n')
    await rpc(
      'repo.execute',
      { root, args: ['stash', 'push', '-u', '-m', 'UI changes'] },
    )

    expect(git(
      root,
      'status',
      '--porcelain',
    )).toBe('')
    await rpc('repo.execute', { root, args: ['stash', 'pop', 'stash@{0}'] })

    expect(await fs.readFile(file, 'utf8')).toBe('draft\n')
    expect(await fs.readFile(tracked, 'utf8')).toContain('added line')
  })

  it('reads and resolves merge conflicts atomically and stages the file', async () => {
    git(repoDir, 'switch', '-c', 'conflict-a')
    await fs.writeFile(path.join(repoDir, 'conflict.txt'), 'alpha\n')
    git(repoDir, 'add', 'conflict.txt')
    git(repoDir, 'commit', '-m', 'Add alpha')

    git(repoDir, 'switch', 'main')
    git(repoDir, 'switch', '-c', 'conflict-b')
    await fs.writeFile(path.join(repoDir, 'conflict.txt'), 'beta\n')
    git(repoDir, 'add', 'conflict.txt')
    git(repoDir, 'commit', '-m', 'Add beta')

    try {
      git(repoDir, 'merge', 'conflict-a')
    } catch {
      // Expected merge conflict
    }

    const snap = await rpc<RepositorySnapshot>('repo.open', { directory: repoDir })
    expect(snap.operation).toBe('merge')
    expect(snap.tree.hasConflicts).toBe(true)

    const conflictChange = snap.tree.unstaged.find((c) => c.path === 'conflict.txt')!
    const session = await rpc<ConflictSession | null>('conflict.read', {
      root: repoDir,
      change: conflictChange,
    })
    expect(session).not.toBeNull()
    expect(session!.blocks).toHaveLength(1)

    await rpc('conflict.save', {
      root: repoDir,
      change: conflictChange,
      choices: ['both'],
      entries: session!.entries,
      originalHash: session!.originalHash,
    })

    const resolvedContent = await fs.readFile(path.join(repoDir, 'conflict.txt'), 'utf8')
    expect(resolvedContent).toBe('beta\nalpha\n')

    const resolvedSnap = await rpc<RepositorySnapshot>('repo.open', { directory: repoDir })
    expect(resolvedSnap.tree.hasConflicts).toBe(false)
    await rpc('repo.execute', { root: repoDir, args: ['merge', '--continue'] })
  })

  it('persists preferences and resolves dropped paths', async () => {
    const saved = await rpc<Record<string, unknown>>('prefs.save', { key: 'uiScale', value: 110 })
    expect(saved.uiScale).toBe(110)

    const all = await rpc<Record<string, unknown>>('prefs.getAll')
    expect(all.uiScale).toBe(110)

    const resolved = await rpc<string[]>('fs.resolveDroppedPaths', {
      paths: [path.join(repoDir, 'notes.txt'), path.join(repoDir, '.git')],
    })
    expect(resolved).toEqual([repoDir])
  })
})
