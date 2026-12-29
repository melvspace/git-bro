export interface DiffRow {
  readonly left: number | null
  readonly right: number | null
}

export interface LineNumbers {
  readonly before: number | null
  readonly after: number | null
}

export interface Hunk {
  readonly header: number
  readonly before: number
  readonly removed: number
  readonly after: number
  readonly added: number
  readonly changes: number[]
  end: number
}

const HUNK_HEADER_RE = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/

export class Patch {
  readonly lines: string[] = []
  readonly numbers: LineNumbers[] = []
  readonly hunks = new Map<number, Hunk>()
  insertions = 0
  deletions = 0
  truncated = false
  readonly startIndex: number
  readonly selectable: boolean
  private _split: DiffRow[] | null = null

  constructor(diff: string) {
    let start = 0
    let before = 0
    let after = 0
    let files = 0
    let current: Hunk | null = null
    let safe = diff.endsWith('\n') && !diff.includes('\uFFFD')

    while (start < diff.length) {
      const next = diff.indexOf('\n', start)
      const end = next < 0 ? diff.length : next
      const index = this.lines.length

      if (index >= 50000 || end - start > 10000) {
        this.truncated = true
        break
      }

      const line = diff.slice(start, end)
      this.lines.push(line)
      start = end + 1

      const match = HUNK_HEADER_RE.exec(line)

      if (line.startsWith('diff --git ')) {
        files++
        current = null
      }

      if (match) {
        current = {
          header: index,
          before: Number.parseInt(match[1]!, 10),
          removed: Number.parseInt(match[2] ?? '1', 10),
          after: Number.parseInt(match[3]!, 10),
          added: Number.parseInt(match[4] ?? '1', 10),
          changes: [],
          end: 0,
        }
        this.hunks.set(index, current)
        before = current.before
        after = current.after
      }

      if (line.startsWith('\\') || line.includes('Subproject commit ')) {
        safe = false
      }

      if (current === null || match !== null || line.startsWith('\\')) {
        this.numbers.push({ before: null, after: null })
        continue
      }

      const minus = line.startsWith('-')
      const plus = line.startsWith('+')

      if (minus || plus) {
        current.changes.push(index)
        if (plus) {
          this.insertions++
        } else {
          this.deletions++
        }
      }

      this.numbers.push({
        before: plus ? null : before++,
        after: minus ? null : after++,
      })
      current.end = index + 1
    }

    this.selectable = safe && !this.truncated && files === 1 && this.hunks.size > 0
    const firstHunk = this.hunks.keys().next()
    this.startIndex = files === 1 && !firstHunk.done ? firstHunk.value : 0
  }

  changed(index: number): boolean {
    const n = this.numbers[index]
    if (!n) return false
    return (n.before === null) !== (n.after === null)
  }

  get split(): DiffRow[] {
    if (this._split) return this._split
    const rows: DiffRow[] = []
    let i = this.startIndex

    while (i < this.lines.length) {
      if (!this.changed(i)) {
        rows.push({ left: i, right: i })
        i++
        continue
      }

      const removed = i
      while (i < this.lines.length && this.changed(i) && this.lines[i]!.startsWith('-')) {
        i++
      }

      const added = i
      while (i < this.lines.length && this.changed(i) && this.lines[i]!.startsWith('+')) {
        i++
      }

      for (let j = 0; removed + j < added || added + j < i; j++) {
        rows.push({
          left: removed + j < added ? removed + j : null,
          right: added + j < i ? added + j : null,
        })
      }
    }

    this._split = rows
    return rows
  }

  /**
   * The index is the baseline in both directions. Keep its unselected
   * lines as context and recompute offsets only from selected changes.
   */
  selection(selected: ReadonlySet<number>, reverse = false): string {
    if (!this.selectable || selected.size === 0) {
      throw new Error('Select complete lines in a single text diff.')
    }
    for (const idx of selected) {
      if (!this.changed(idx)) {
        throw new Error('Select complete lines in a single text diff.')
      }
    }

    const parts: string[] = []

    for (let i = 0; i < this.startIndex; i++) {
      const line = this.lines[i]!
      if (line.startsWith('old mode ') || line.startsWith('new mode ')) {
        continue
      }
      parts.push(`${line}\n`)
    }

    let delta = 0

    for (const hunk of this.hunks.values()) {
      if (!hunk.changes.some((idx) => selected.has(idx))) continue

      const source = reverse ? hunk.after : hunk.before
      const count = reverse ? hunk.added : hunk.removed
      const body: string[] = []
      let resultCount = count

      for (let i = hunk.header + 1; i < hunk.end; i++) {
        const line = this.lines[i]!

        if (this.changed(i)) {
          const fromIndex = line.startsWith(reverse ? '+' : '-')

          if (!selected.has(i)) {
            if (fromIndex) body.push(` ${line.slice(1)}\n`)
            continue
          }

          resultCount += fromIndex ? -1 : 1
        }

        body.push(`${line}\n`)
      }

      const target = source + delta + (count === 0 ? 1 : 0) - (resultCount === 0 ? 1 : 0)
      const baseRange = `${source},${count}`
      const resultRange = `${target},${resultCount}`
      parts.push(
        reverse ? `@@ -${resultRange} +${baseRange} @@\n` : `@@ -${baseRange} +${resultRange} @@\n`,
      )
      parts.push(...body)
      delta += resultCount - count
    }

    return parts.join('')
  }
}
