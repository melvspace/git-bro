import type { ConflictBlock, Resolution } from '../schemas/domain.js'

const OPENING_RE = /^(<{3,})(?: (.*))?$/
const LINE_RE = /[^\n]*(?:\n|$)/g

export interface ParsedConflictDocument {
  readonly text: string
  readonly blocks: readonly ConflictBlock[]
}

export function resolveBlock(block: ConflictBlock, choice: Resolution): string {
  switch (choice) {
    case 'current':
      return block.current
    case 'incoming':
      return block.incoming
    case 'both':
      return block.current + block.incoming
  }
}

export function parseConflictDocument(text: string): ParsedConflictDocument {
  const matches: Array<{ text: string; start: number; end: number }> = []
  LINE_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = LINE_RE.exec(text)) !== null) {
    matches.push({ text: m[0], start: m.index, end: m.index + m[0].length })
    if (m[0].length === 0) break
  }

  const trimLine = (i: number) => matches[i]!.text.replace(/\s+$/, '')
  const blocks: ConflictBlock[] = []

  for (let i = 0; i < matches.length; i++) {
    const match = OPENING_RE.exec(trimLine(i))
    if (!match) continue

    const markerSize = match[1]!.length
    const start = i
    const separator = '='.repeat(markerSize)
    const baseMarker = '|'.repeat(markerSize)
    const endMarker = '>'.repeat(markerSize)
    let base: number | null = null
    i++

    while (i < matches.length && trimLine(i) !== separator) {
      const value = trimLine(i)
      if (value === baseMarker || value.startsWith(`${baseMarker} `)) {
        base = i
      }
      if (OPENING_RE.test(value)) {
        throw new Error('Nested conflict markers require an external editor.')
      }
      i++
    }

    const middle = i
    i++

    while (
      i < matches.length &&
      trimLine(i) !== endMarker &&
      !trimLine(i).startsWith(`${endMarker} `)
    ) {
      if (OPENING_RE.test(trimLine(i))) {
        throw new Error('Nested conflict markers require an external editor.')
      }
      i++
    }

    if (i >= matches.length) {
      throw new Error('Incomplete conflict markers. Finish editing the file before staging.')
    }

    const right = trimLine(i).slice(markerSize).trim()
    blocks.push({
      start: matches[start]!.start,
      end: matches[i]!.end,
      line: start + 1,
      current: text.slice(matches[start]!.end, matches[base ?? middle]!.start),
      incoming: text.slice(matches[middle]!.end, matches[i]!.start),
      left: match[2] ?? 'Current',
      right: right.length === 0 ? 'Incoming' : right,
    })
  }

  return { text, blocks }
}

export function applyConflictResolutions(
  document: ParsedConflictDocument,
  choices: readonly Resolution[],
): string {
  if (choices.length !== document.blocks.length || choices.length === 0) {
    throw new Error('Choose a resolution for every conflict.')
  }

  const parts: string[] = []
  let position = 0

  for (let i = 0; i < document.blocks.length; i++) {
    const block = document.blocks[i]!
    parts.push(document.text.slice(position, block.start))
    parts.push(resolveBlock(block, choices[i]!))
    position = block.end
  }

  parts.push(document.text.slice(position))
  return parts.join('')
}
