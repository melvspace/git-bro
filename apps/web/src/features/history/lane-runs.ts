import type { Commit, GraphRow } from '@git3/contracts'

const MIN_RUN = 5

export interface LaneRun {
  first: Commit
  last: Commit
  count: number
}

export function findLaneRuns(
  rows: readonly GraphRow[],
  labels: ReadonlyMap<string, readonly string[]>,
  head: string | null,
) {
  const runs = new Map<string, LaneRun>()
  const pending = new Map<number, Commit[]>()

  const finish = (lane: number) => {
    const commits = pending.get(lane)
    pending.delete(lane)

    if (!commits || commits.length < MIN_RUN) return

    const run = {
      first: commits[0]!,
      last: commits.at(-1)!,
      count: commits.length,
    }

    for (const commit of commits) runs.set(commit.id, run)
  }

  for (const row of rows) {
    const { commit, lane } = row

    // A removable node must leave every track in the same lane. Preserve tips,
    // branch points, merges, named revisions and roots as navigation targets.
    if (
      row.hasBends
      || commit.id === head
      || labels.has(commit.id)
      || commit.parents.length !== 1
      || row.before[lane] !== commit.id
      || row.after[lane] !== commit.parents[0]
    ) {
      finish(lane)

      continue
    }

    // Dates can interleave unrelated lanes, and a vacated lane can be reused.
    const chain = pending.get(lane)

    if (chain?.at(-1)?.parents[0] === commit.id) {
      chain.push(commit)
    } else {
      finish(lane)
      pending.set(lane, [commit])
    }
  }

  for (const lane of pending.keys()) finish(lane)

  return runs
}

export function projectHistory(
  history: readonly GraphRow[],
  runs: ReadonlyMap<string, LaneRun>,
  collapse: boolean,
  exceptions: ReadonlySet<string>,
) {
  const counts = new Map<string, number>()
  const indices = new Map<string, number>()
  const rows: GraphRow[] = []

  for (const row of history) {
    const id = row.commit.id
    const run = runs.get(id)

    if (run && collapse !== exceptions.has(run.first.id)) {
      if (id !== run.first.id) {
        indices.set(id, indices.get(run.first.id)!)

        continue
      }

      counts.set(id, run.count)
    }

    indices.set(id, rows.length)
    rows.push(row)
  }

  return { rows, counts, indices }
}
