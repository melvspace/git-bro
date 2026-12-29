import { describe, expect, it } from 'vitest'
import {
  Patch,
  applyConflictResolutions,
  authorInitials,
  buildRefTree,
  commitRevision,
  computeGraphGeometry,
  getRevisionActions,
  layoutGraph,
  parseConflictDocument,
  parseNumstat,
  parseWorkingTree,
  parseWorktrees,
  refRevision,
  revealGraphLane,
  visibleRefNodes,
  type Commit,
  type RepositorySnapshot,
} from '../index.js'

describe('Patch', () => {
  const sampleDiff = [
    'diff --git a/app.ts b/app.ts',
    'index 1111111..2222222 100644',
    '--- a/app.ts',
    '+++ b/app.ts',
    '@@ -1,4 +1,5 @@',
    ' const a = 1',
    '-const b = 2',
    '+const b = 20',
    '+const c = 30',
    ' const d = 4',
    '',
  ].join('\n')

  it('parses hunks, counts, line numbers, and split rows', () => {
    const patch = new Patch(sampleDiff)
    expect(patch.selectable).toBe(true)
    expect(patch.insertions).toBe(2)
    expect(patch.deletions).toBe(1)
    expect(patch.hunks.size).toBe(1)
    expect(patch.startIndex).toBe(4)

    const hunk = patch.hunks.get(4)!
    expect(hunk.changes).toEqual([6, 7, 8])
    expect(patch.split.length).toBeGreaterThan(0)
  })

  it('builds partial forward and reverse selection patches', () => {
    const patch = new Patch(sampleDiff)
    const forward = patch.selection(new Set([7]), false)
    expect(forward).toContain('@@ -1,4 +1,5 @@')
    expect(forward).toContain(' const b = 2\n')
    expect(forward).toContain('+const b = 20\n')
    expect(forward).not.toContain('+const c = 30\n')

    const reverse = patch.selection(new Set([8]), true)
    expect(reverse).toContain('@@ -1,4 +1,5 @@')
    expect(reverse).toContain(' const b = 20\n')
    expect(reverse).toContain('+const c = 30\n')
  })
})

describe('ConflictDocument', () => {
  it('parses standard and diff3 conflict markers and applies resolutions', () => {
    const raw = [
      'top',
      '<<<<<<< HEAD',
      'mine',
      '||||||| base',
      'orig',
      '=======',
      'theirs',
      '>>>>>>> feat',
      'bottom',
      '',
    ].join('\n')

    const doc = parseConflictDocument(raw)
    expect(doc.blocks).toHaveLength(1)
    expect(doc.blocks[0]!.left).toBe('HEAD')
    expect(doc.blocks[0]!.right).toBe('feat')
    expect(doc.blocks[0]!.current).toBe('mine\n')
    expect(doc.blocks[0]!.incoming).toBe('theirs\n')

    expect(applyConflictResolutions(doc, ['current'])).toBe('top\nmine\nbottom\n')
    expect(applyConflictResolutions(doc, ['incoming'])).toBe('top\ntheirs\nbottom\n')
    expect(applyConflictResolutions(doc, ['both'])).toBe('top\nmine\ntheirs\nbottom\n')
  })

  it('rejects nested and incomplete conflict markers', () => {
    expect(() =>
      parseConflictDocument('<<<<<<< HEAD\n<<<<<<< inner\n=======\n>>>>>>> x\n'),
    ).toThrow(/Nested conflict markers/)
    expect(() => parseConflictDocument('<<<<<<< HEAD\nfoo\n=======\nbar\n')).toThrow(
      /Incomplete conflict markers/,
    )
  })
})

describe('Graph layout & geometry', () => {
  const commits: Commit[] = [
    { id: 'c4', parents: ['c3', 'c2'], author: 'Mira Cole', date: '2026-12-08', subject: 'Merge' },
    { id: 'c3', parents: ['c1'], author: 'Noah Lane', date: '2026-12-07', subject: 'Main' },
    { id: 'c2', parents: ['c1'], author: 'Iris Park', date: '2026-12-07', subject: 'Feat' },
    { id: 'c1', parents: [], author: 'Eli', date: '2026-12-06', subject: 'Init' },
  ]

  it('lays out lanes and preserves continuity across pages', () => {
    const full = layoutGraph(commits)
    expect(full[0]!.lane).toBe(0)
    expect(full[0]!.merge).toBe(true)
    expect(full[0]!.after).toEqual(['c3', 'c2'])
    expect(full[2]!.lane).toBe(1)

    const page1 = layoutGraph(commits.slice(0, 2))
    const page2 = layoutGraph(commits.slice(2), page1[1]!.after)
    expect(page2[0]!.lane).toBe(full[2]!.lane)
    expect(page2[1]!.lane).toBe(full[3]!.lane)
  })

  it('computes initials and geometry reveal offsets', () => {
    expect(authorInitials('Mira Cole')).toBe('MC')
    expect(authorInitials('Eli')).toBe('E')
    expect(authorInitials('   ')).toBe('?')

    const geom = computeGraphGeometry(12, 500)
    expect(geom.maxOffset).toBeGreaterThan(0)
    const offset = revealGraphLane(geom, 10, 0)
    expect(offset).toBeGreaterThan(0)
  })
})

describe('Parsers & Revision actions', () => {
  it('parses working tree status, worktrees, and numstat', () => {
    const tree = parseWorkingTree('M  a.ts\0 M b.ts\0?? c.ts\0UU d.ts\0')
    expect(tree.staged).toEqual([{ path: 'a.ts', status: 'M', staged: true }])
    expect(tree.unstaged).toHaveLength(3)
    expect(tree.hasConflicts).toBe(true)
    expect(tree.count).toBe(4)

    const wts = parseWorktrees(
      'worktree /repo\0HEAD abcdef123456\0branch refs/heads/main\0\0worktree /repo-wt\0HEAD 1234567890ab\0locked\0\0',
    )
    expect(wts).toHaveLength(2)
    expect(wts[0]!.label).toBe('main')
    expect(wts[1]!.label).toBe('Detached 12345678')
    expect(wts[1]!.locked).toBe(true)

    const stats = parseNumstat('10\t2\tsrc/a.ts\0-\t-\timg.png\0')
    expect(stats).toEqual([
      { path: 'src/a.ts', added: 10, removed: 2 },
      { path: 'img.png', added: null, removed: null },
    ])
  })

  it('computes revision actions and ref tree', () => {
    const repo: RepositorySnapshot = {
      root: '/repo',
      branch: 'main',
      currentRef: 'refs/heads/main',
      head: 'aaaa1111',
      firstPage: { commits: [], next: null },
      historyTips: ['aaaa1111', 'bbbb2222'],
      refs: {
        'refs/heads/main': 'aaaa1111',
        'refs/heads/feat/x': 'bbbb2222',
        'refs/remotes/origin/main': 'aaaa1111',
        'refs/tags/v1.0.0': 'aaaa1111',
      },
      stashes: { 'stash@{0}': 'WIP on main' },
      tree: { staged: [], unstaged: [], hasConflicts: false, count: 0 },
      operation: null,
      upstream: 'origin/main',
      tracking: { 'refs/heads/main': { remote: 'origin', branch: 'main' } },
      ahead: 0,
      behind: 0,
      upstreamGone: false,
      remotes: ['origin'],
      worktrees: [],
      canIntegrate: true,
    }

    const actions = getRevisionActions(
      repo,
      refRevision(repo, 'refs/heads/feat/x'),
      refRevision(repo, 'refs/heads/main'),
    )
    expect(actions.map((a) => a.kind)).toEqual(['merge', 'squash', 'rebase', 'compare'])

    const cherry = getRevisionActions(
      repo,
      commitRevision({ id: 'cccc3333', parents: ['aaaa1111'], author: 'A', date: '2026', subject: 'S' }),
      refRevision(repo, 'refs/heads/main'),
    )
    expect(cherry.map((a) => a.kind)).toEqual(['cherryPick', 'compare'])

    const tree = buildRefTree(Object.keys(repo.refs), repo.stashes, { remotes: repo.remotes })
    const rows = visibleRefNodes(tree, new Set(['refs/heads', 'refs/heads/feat']))
    expect(rows.some((r) => r.path === 'refs/heads/feat/x')).toBe(true)
  })
})
