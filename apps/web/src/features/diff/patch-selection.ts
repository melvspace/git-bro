import type { Patch } from '@git3/contracts'
import type { AnnotationSide, SelectedLineRange } from '@pierre/diffs'

export function findChangedIndexForLine(
  patch: Patch,
  lineNumber: number,
  side: AnnotationSide,
): number | null {
  for (let i = patch.startIndex; i < patch.lines.length; i++) {
    if (!patch.changed(i)) continue
    const num = patch.numbers[i]
    if (!num) continue
    if (side === 'deletions' && num.before === lineNumber && num.after === null) {
      return i
    }
    if (side === 'additions' && num.after === lineNumber && num.before === null) {
      return i
    }
  }
  return null
}

function findNearestPatchIndex(
  patch: Patch,
  lineNumber: number,
  side: AnnotationSide | undefined,
): number | null {
  for (let i = patch.startIndex; i < patch.lines.length; i++) {
    const num = patch.numbers[i]
    if (!num) continue
    if (side === 'deletions' && num.before === lineNumber) return i
    if (side === 'additions' && num.after === lineNumber) return i
    if (side === undefined && (num.after === lineNumber || num.before === lineNumber)) return i
  }
  return null
}

export function mapRangeToPatchIndices(patch: Patch, range: SelectedLineRange | null): Set<number> {
  const result = new Set<number>()
  if (!range || !patch.selectable) return result

  const startSide = range.side
  const endSide = range.endSide ?? range.side

  if (startSide && endSide && startSide === endSide) {
    const lo = Math.min(range.start, range.end)
    const hi = Math.max(range.start, range.end)
    for (let i = patch.startIndex; i < patch.lines.length; i++) {
      if (!patch.changed(i)) continue
      const num = patch.numbers[i]
      if (!num) continue
      const n = startSide === 'deletions' ? num.before : num.after
      if (n !== null && n >= lo && n <= hi) result.add(i)
    }
    return result
  }

  const startIdx = findNearestPatchIndex(patch, range.start, startSide)
  const endIdx = findNearestPatchIndex(patch, range.end, endSide)
  if (startIdx === null || endIdx === null) return result

  const lo = Math.min(startIdx, endIdx)
  const hi = Math.max(startIdx, endIdx)
  for (let i = lo; i <= hi; i++) {
    if (patch.changed(i)) result.add(i)
  }
  return result
}
