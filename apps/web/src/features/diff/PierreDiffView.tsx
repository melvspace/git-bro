import type { Hunk, Patch } from '@git3/contracts'
import {
  parsePatchFiles,
  type DiffLineAnnotation,
  type FileDiffMetadata,
  type SelectedLineRange,
} from '@pierre/diffs'
import { FileDiff } from '@pierre/diffs/react'
import { ChevronDown, ChevronRight, Minus, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { findChangedIndexForLine } from './patch-selection'

const PIERRE_UNSAFE_CSS = `
:host {
  --diffs-bg: #17181b;
  --diffs-font-family: "JetBrains Mono Variable", "JetBrains Mono", "SF Mono", Consolas, monospace;
  --diffs-font-size: 12.5px;
  --diffs-line-height: 1.55;
  --diffs-addition-color-override: #3fb950;
  --diffs-deletion-color-override: #f85149;
}
`

interface HunkAnnotationMeta {
  readonly hunk: Hunk
  readonly headerText: string
}

function countFileChanges(file: FileDiffMetadata): { added: number; removed: number } {
  let added = 0
  let removed = 0
  for (const hunk of file.hunks) {
    added += hunk.additionLines
    removed += hunk.deletionLines
  }
  return { added, removed }
}

function buildHunkAnnotations(patch: Patch): DiffLineAnnotation<HunkAnnotationMeta>[] {
  const list: DiffLineAnnotation<HunkAnnotationMeta>[] = []
  let idx = 0
  for (const hunk of patch.hunks.values()) {
    if (hunk.changes.length === 0) continue
    const headerText = patch.lines[hunk.header] ?? ''
    if (idx === 0) {
      list.push({ side: 'additions', lineNumber: 0, metadata: { hunk, headerText } })
    } else if (hunk.after > 0) {
      list.push({ side: 'additions', lineNumber: hunk.after, metadata: { hunk, headerText } })
    } else {
      list.push({ side: 'deletions', lineNumber: hunk.before, metadata: { hunk, headerText } })
    }
    idx++
  }
  return list
}

export function PierreDiffView({
  diff,
  patch,
  sideBySide,
  wrap,
  selectable,
  staged,
  selectedRange,
  onSelectRange,
  onStageIndices,
}: {
  diff: string
  patch: Patch
  sideBySide: boolean
  wrap: boolean
  selectable: boolean
  staged: boolean
  selectedRange: SelectedLineRange | null
  onSelectRange: (range: SelectedLineRange | null) => void
  onStageIndices: (indices: number[]) => void
}) {
  const [collapsed, setCollapsed] = useState<Set<number>>(() => new Set())

  const files = useMemo(() => {
    try {
      const parsed = parsePatchFiles(diff)
      return parsed.flatMap((entry) => entry.files)
    } catch {
      return []
    }
  }, [diff])

  const hunkAnnotations = useMemo(
    () => (selectable && files.length === 1 ? buildHunkAnnotations(patch) : undefined),
    [selectable, files.length, patch],
  )

  const options = useMemo(
    () => ({
      theme: 'pierre-dark',
      themeType: 'dark' as const,
      diffStyle: sideBySide ? ('split' as const) : ('unified' as const),
      diffIndicators: 'bars' as const,
      lineDiffType: 'word' as const,
      overflow: wrap ? ('wrap' as const) : ('scroll' as const),
      disableFileHeader: true,
      enableLineSelection: selectable,
      enableGutterUtility: selectable,
      onLineSelectionEnd: selectable ? onSelectRange : undefined,
      unsafeCSS: PIERRE_UNSAFE_CSS,
    }),
    [sideBySide, wrap, selectable, onSelectRange],
  )

  if (files.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-[13px] text-muted">
        No textual changes
      </div>
    )
  }

  const isMultiFile = files.length > 1
  const verb = staged ? 'Unstage' : 'Stage'

  const toggleCollapse = (idx: number) => {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(idx)) next.delete(idx)
      else next.add(idx)
      return next
    })
  }

  return (
    <div className="min-h-full bg-base">
      {files.map((fileDiff, idx) => {
        const isCollapsed = collapsed.has(idx)
        const counts = isMultiFile ? countFileChanges(fileDiff) : null

        return (
          <div
            key={`${fileDiff.name}-${idx}`}
            className={isMultiFile ? 'border-b border-edge' : ''}
          >
            {isMultiFile && (
              <button
                type="button"
                onClick={() => toggleCollapse(idx)}
                className="flex h-9 w-full items-center gap-2 bg-panel px-3 text-left hover:bg-hover/60 cursor-pointer"
              >
                {isCollapsed ? (
                  <ChevronRight size={14} className="shrink-0 text-muted" />
                ) : (
                  <ChevronDown size={14} className="shrink-0 text-muted" />
                )}
                <span className="min-w-0 flex-1 truncate font-mono text-[12px] font-medium text-ink">
                  {fileDiff.name}
                </span>
                {counts && (
                  <span className="flex shrink-0 items-center gap-2 font-mono text-[12px] tabular-nums">
                    <span className="text-green">+{counts.added}</span>
                    <span className="text-accent">-{counts.removed}</span>
                  </span>
                )}
              </button>
            )}

            {!isCollapsed && (
              <FileDiff<HunkAnnotationMeta>
                fileDiff={fileDiff}
                options={options}
                selectedLines={selectable && !isMultiFile ? selectedRange : undefined}
                lineAnnotations={!isMultiFile ? hunkAnnotations : undefined}
                disableWorkerPool={true}
                renderAnnotation={
                  selectable && !isMultiFile
                    ? (annotation) => (
                        <div className="flex items-center justify-between gap-2 border-y border-edge/80 bg-panel/95 px-3 py-1 font-sans">
                          <span className="truncate font-mono text-[11px] text-muted">
                            {annotation.metadata.headerText}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onStageIndices(annotation.metadata.hunk.changes)
                            }}
                            className="inline-flex h-6 shrink-0 items-center gap-1 rounded bg-raised px-2 text-[11px] font-medium text-ink hover:bg-hover cursor-pointer"
                          >
                            {staged ? <Minus size={12} /> : <Plus size={12} />}
                            <span>{verb} hunk</span>
                          </button>
                        </div>
                      )
                    : undefined
                }
                renderGutterUtility={
                  selectable && !isMultiFile
                    ? (getHoveredLine) => {
                        const hovered = getHoveredLine()
                        if (!hovered) return null
                        const patchIdx = findChangedIndexForLine(
                          patch,
                          hovered.lineNumber,
                          hovered.side,
                        )
                        if (patchIdx === null) return null
                        return (
                          <button
                            type="button"
                            title={`${verb} line`}
                            onClick={(e) => {
                              e.stopPropagation()
                              onStageIndices([patchIdx])
                            }}
                            className="inline-flex h-4 w-4 items-center justify-center rounded bg-blue text-base hover:brightness-110 cursor-pointer"
                          >
                            {staged ? (
                              <Minus size={11} strokeWidth={2.5} />
                            ) : (
                              <Plus size={11} strokeWidth={2.5} />
                            )}
                          </button>
                        )
                      }
                    : undefined
                }
              />
            )}
          </div>
        )
      })}
    </div>
  )
}
