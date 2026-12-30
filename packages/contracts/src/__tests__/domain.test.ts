import { describe, expect, it } from 'vitest'
import {
  GRAPH_AUTHOR_THRESHOLD,
  GRAPH_MARGIN,
  Patch,
  applyConflictResolutions,
  authorInitials,
  buildRefTree,
  commitRevision,
  computeGraphGeometry,
  getRevisionActions,
  graphLaneCenter,
  graphTrackLeft,
  graphTrackRight,
  isGraphLaneVisible,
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

function makeSampleRepo(overrides?: Partial<RepositorySnapshot>): RepositorySnapshot {
  return {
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
      'refs/remotes/origin/feat/x': 'bbbb2222',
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
    ...overrides,
  }
}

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

  it('caps saved graph widths at the last lane, including at fractional zoom', () => {
    for (const lanes of [1, 2, 3, 8]) {
      for (const pixelRatio of [1, 1.3, 1.8]) {
        const graph = computeGraphGeometry(
          lanes,
          1520,
          { preferredWidth: 1341, pixelRatio },
        )
        const lastLane = graphLaneCenter(graph, lanes - 1)

        expect(graph.width).toBeCloseTo(lastLane + GRAPH_MARGIN)
        expect(graph.maxWidth).toBe(graph.width)
        expect(graph.maxOffset).toBe(0)
        expect(graph.canToggleFit).toBe(false)
      }
    }
  })

  it('fits a 15-lane graph into 320 pixels at regular spacing', () => {
    const graph = computeGraphGeometry(
      15,
      1000,
      { pixelRatio: 1.5, preferredWidth: 432 },
    )

    expect(graph.spacing).toBe(20)
    expect(graph.width).toBe(320)
    expect(graph.maxOffset).toBe(0)
    expect(graph.canToggleFit).toBe(false)
  })

  it('keeps a smaller preferred width usable when a wider history needs it', () => {
    const preference = { preferredWidth: 180 }
    const narrow = computeGraphGeometry(
      2,
      900,
      preference,
    )
    const wide = computeGraphGeometry(
      12,
      900,
      preference,
    )

    expect(narrow.width).toBe(60)
    expect(narrow.minWidth).toBe(narrow.maxWidth)
    expect(wide.width).toBe(180)
    expect(wide.maxWidth).toBe(wide.contentWidth)
    expect(wide.maxOffset).toBeGreaterThan(0)
    expect(wide.canToggleFit).toBe(true)
  })

  it('aligns the divider to device pixels without changing regular lane positions', () => {
    for (const pixelRatio of [0.7, 1, 1.125, 1.29999995, 1.8, 2]) {
      const positions = new Set<number>()

      for (let step = 0; step < 60; step++) {
        const preferredWidth = 162 + step / pixelRatio
        const graph = computeGraphGeometry(
          18,
          964,
          { pixelRatio, preferredWidth },
        )
        const pixels = graph.width * pixelRatio

        const distance = Math.abs(graph.width - preferredWidth) * pixelRatio
        expect(pixels).toBeCloseTo(Math.round(pixels))
        expect(distance).toBeLessThanOrEqual(0.50001)
        positions.add(graphLaneCenter(graph, 4))

        const full = computeGraphGeometry(
          18,
          964,
          { pixelRatio, preferredWidth: graph.maxWidth },
        )

        expect(full.maxOffset).toBe(0)
        expect(full.canToggleFit).toBe(false)
      }

      expect(positions.size).toBe(1)
    }
  })

  it('keeps all lanes fitted when resizing and preserves the regular width', () => {
    const options = { fitAll: true, preferredWidth: 240, pixelRatio: 1.3 }
    const full = computeGraphGeometry(
      42,
      900,
      options,
    )
    const smaller = computeGraphGeometry(
      42,
      900,
      { ...options, fitWidth: full.width - 1 },
    )

    expect(smaller.maxOffset).toBe(0)
    expect(smaller.spacing).toBeLessThan(full.spacing)
    expect(full.spacing - smaller.spacing).toBeLessThan(0.05)
    expect(graphLaneCenter(smaller, 41)).toBeCloseTo(smaller.width - GRAPH_MARGIN)

    const normal = computeGraphGeometry(
      42,
      900,
      { ...options, fitAll: false, fitWidth: smaller.width },
    )

    expect(normal.width).toBe(240)
    expect(normal.maxOffset).toBeGreaterThan(0)
  })

  it('reserves the author column through subpixel changes in the pane width', () => {
    for (const pixelRatio of [0.7, 1.1, 1.25, 1.29999995, 1.625]) {
      for (let step = 0; step < 60; step++) {
        const noise = step % 2 ? 0.00004 : -0.00004
        const available = 1100 + (step + 0.5) / pixelRatio + noise
        const graph = computeGraphGeometry(
          60,
          available,
          { pixelRatio },
        )
        const remaining = available - graph.titleStart

        expect(remaining).toBeGreaterThanOrEqual(GRAPH_AUTHOR_THRESHOLD - 0.00001)
        expect(remaining).toBeLessThan(GRAPH_AUTHOR_THRESHOLD + 1 / pixelRatio)
      }
    }
  })

  it('keeps both outer lanes visible when only the margins overflow', () => {
    const full = computeGraphGeometry(6, 800)
    const graph = computeGraphGeometry(
      6,
      800,
      { preferredWidth: full.width - 3 },
    )

    expect(graph.maxOffset).toBe(3)

    for (const offset of [0, 1.5, graph.maxOffset]) {
      const mirrored = graph.maxOffset - offset
      const left = graphTrackLeft(graph, offset)

      expect(left).toBeLessThan(GRAPH_MARGIN)
      expect(graphTrackRight(graph, mirrored)).toBeCloseTo(graph.width - left)

      for (const lane of [0, 5]) {
        const revealed = revealGraphLane(
          graph,
          lane,
          offset,
        )

        expect(revealed).toBe(offset)
      }
    }
  })

  it('computes initials, fit-all compression, edge pinning, and lane reveal', () => {
    expect(authorInitials('Mira Cole')).toBe('MC')
    expect(authorInitials('Eli')).toBe('E')
    expect(authorInitials('   ')).toBe('?')

    const geom = computeGraphGeometry(12, 500)
    expect(geom.maxOffset).toBeGreaterThan(0)
    expect(isGraphLaneVisible(geom, 0, 0)).toBe(true)
    expect(isGraphLaneVisible(geom, 11, 0)).toBe(false)

    // Revealing a far-right lane scrolls horizontally so it enters the visible track
    const rightOffset = revealGraphLane(geom, 11, 0)
    expect(rightOffset).toBeGreaterThan(0)
    expect(isGraphLaneVisible(geom, 11, rightOffset)).toBe(true)
    expect(graphTrackLeft(geom, rightOffset)).toBe(geom.gutter)

    // Revealing lane 0 from the far right scrolls back to the left
    const leftOffset = revealGraphLane(geom, 0, geom.maxOffset)
    expect(leftOffset).toBeLessThan(geom.maxOffset)
    expect(isGraphLaneVisible(geom, 0, leftOffset)).toBe(true)
    expect(graphTrackRight(geom, 0)).toBe(geom.width - geom.gutter)

    // Fit-all mode compresses spacing when natural width exceeds maxWidth
    const fit = computeGraphGeometry(
      20,
      500,
      { fitAll: true },
    )

    expect(fit.maxOffset).toBe(0)
    expect(fit.canToggleFit).toBe(true)
    expect(fit.spacing).toBeLessThan(geom.spacing)
    expect(graphLaneCenter(fit, 19)).toBeLessThanOrEqual(fit.width)
  })
})

describe('Parsers, RefTree & Revision actions', () => {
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

  it('builds ref tree with slash-named remotes, worktrees, and search filter', () => {
    const tree = buildRefTree(
      ['refs/heads/main', 'refs/heads/feat/ui', 'refs/remotes/team/origin/main', 'refs/tags/v1.0'],
      { 'stash@{0}': 'WIP ui' },
      {
        remotes: ['team/origin'],
        worktrees: [
          { path: '/repo', head: '11111111', ref: 'refs/heads/main', locked: false, prunable: false, label: 'main' },
          { path: '/repo-ui', head: '22222222', ref: 'refs/heads/feat/ui', locked: false, prunable: false, label: 'feat/ui' },
        ],
      },
    )

    const remoteRoot = tree.roots.get('refs/remotes')!
    expect(remoteRoot.folders.has('team/origin')).toBe(true)
    const rows = visibleRefNodes(tree, new Set(['worktrees', 'refs/heads', 'refs/heads/feat']))
    expect(rows.some((r) => r.worktree?.path === '/repo-ui')).toBe(true)
    expect(rows.some((r) => r.path === 'refs/heads/feat/ui')).toBe(true)

    const filteredTree = buildRefTree(
      ['refs/heads/main', 'refs/heads/feat/ui'],
      { 'stash@{0}': 'WIP ui' },
      { filter: 'ui' },
    )
    const filteredRows = visibleRefNodes(filteredTree, new Set(), true)
    expect(filteredRows.some((r) => r.path === 'refs/heads/feat/ui')).toBe(true)
    expect(filteredRows.some((r) => r.path === 'refs/heads/main')).toBe(false)
  })

  it('computes revision actions across push, merge, squash, rebase, cherry-pick, and compare', () => {
    const repo = makeSampleRepo()

    const localToLocal = getRevisionActions(
      repo,
      refRevision(repo, 'refs/heads/feat/x'),
      refRevision(repo, 'refs/heads/main'),
    )
    expect(localToLocal.map((a) => a.kind)).toEqual(['merge', 'squash', 'rebase', 'compare'])

    const localToRemote = getRevisionActions(
      repo,
      refRevision(repo, 'refs/heads/main'),
      refRevision(repo, 'refs/remotes/origin/feat/x'),
    )
    expect(localToRemote.map((a) => a.kind)).toEqual(['push', 'rebase', 'compare'])

    const singleCommit = commitRevision({
      id: 'cccc3333',
      parents: ['aaaa1111'],
      author: 'A',
      date: '2026',
      subject: 'S',
    })
    expect(
      getRevisionActions(repo, singleCommit, refRevision(repo, 'refs/heads/main')).map((a) => a.kind),
    ).toEqual(['cherryPick', 'compare'])

    const mergeCommit = commitRevision({
      id: 'dddd4444',
      parents: ['aaaa1111', 'bbbb2222'],
      author: 'A',
      date: '2026',
      subject: 'Merge',
    })
    expect(
      getRevisionActions(repo, mergeCommit, refRevision(repo, 'refs/heads/main')).map((a) => a.kind),
    ).toEqual(['compare'])

    const blockedRepo = makeSampleRepo({ canIntegrate: false })
    expect(
      getRevisionActions(
        blockedRepo,
        refRevision(blockedRepo, 'refs/heads/feat/x'),
        refRevision(blockedRepo, 'refs/heads/main'),
      ).map((a) => a.kind),
    ).toEqual(['compare'])
  })
})
