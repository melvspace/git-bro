import { Patch, type Change, type Hunk } from '@git-bro/contracts'
import { Columns2, Rows2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { usePreferencesStore } from '../../state/preferences-store'
import { DiffHunkHeader, DiffLine } from './DiffLineRow'

export function DiffModal({
  path,
  diff,
  change,
  onClose,
  onApply,
}: {
  path: string
  diff: string
  change?: Change
  onClose: () => void
  onApply: (selectedLines: number[]) => void
}) {
  const patch = useMemo(() => new Patch(diff), [diff])
  const [selected, setSelected] = useState<Set<number>>(() => new Set())
  const [split, setSplit] = useState<boolean>(
    () => usePreferencesStore.getState().getInt('splitDiff') === 1,
  )
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth)

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose])

  const selectable = change?.status === 'M' && patch.selectable
  const verb = change?.staged ? 'Unstage' : 'Stage'
  const sideBySide = split && viewportWidth >= 600

  const toggleLine = (idx: number) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(idx)) {
        next.delete(idx)
      } else {
        next.add(idx)
      }
      return next
    })
  }

  const toggleHunk = (hunk: Hunk) => {
    setSelected((prev) => {
      const next = new Set(prev)
      const allSelected = hunk.changes.every((idx) => next.has(idx))
      for (const idx of hunk.changes) {
        if (allSelected) {
          next.delete(idx)
        } else {
          next.add(idx)
        }
      }
      return next
    })
  }

  const toggleLayout = () => {
    setSplit((prev) => {
      const next = !prev
      usePreferencesStore.getState().save('splitDiff', next ? 1 : 0)
      return next
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex h-full w-full max-w-[1280px] flex-col overflow-hidden rounded-lg border border-border bg-panel shadow-2xl">
        <div className="flex h-11 shrink-0 items-center gap-2 pl-4 pr-2">
          <span title={path} className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">
            {path}
          </span>

          {viewportWidth > 520 && patch.hunks.size > 0 && (
            <span className="flex shrink-0 items-center gap-2 pr-2 font-mono text-[12px] tabular-nums">
              <span className="text-green">+{patch.insertions}</span>
              <span className="text-accent">-{patch.deletions}</span>
            </span>
          )}

          {viewportWidth >= 600 && (
            <button
              type="button"
              onClick={toggleLayout}
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-ink hover:bg-hover cursor-pointer"
            >
              {sideBySide ? <Rows2 size={15} /> : <Columns2 size={15} />}
              <span>{sideBySide ? 'Unified' : 'Side by side'}</span>
            </button>
          )}

          <button
            type="button"
            title="Close diff"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink cursor-pointer"
          >
            <X size={17} />
          </button>
        </div>

        <div className="h-px shrink-0 bg-edge" />

        {patch.truncated && (
          <div className="shrink-0 border-b border-edge bg-raised px-4 py-2 text-[12px] text-muted">
            Preview stopped at a long line or 50,000 lines. Partial staging is disabled.
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-auto bg-base">
          {patch.lines.length === 0 && !patch.truncated ? (
            <div className="flex h-full items-center justify-center text-[13px] text-muted">
              No textual changes
            </div>
          ) : sideBySide ? (
            patch.split.map((row, i) => {
              const primaryIdx = row.left ?? row.right!
              const hunk = patch.hunks.get(primaryIdx)
              if (hunk) {
                return (
                  <DiffHunkHeader
                    key={`h-${primaryIdx}`}
                    headerLine={patch.lines[hunk.header]!}
                    hunk={hunk}
                    selectable={selectable}
                    allChecked={hunk.changes.every((idx) => selected.has(idx))}
                    onToggleHunk={toggleHunk}
                  />
                )
              }
              return (
                <div
                  key={`s-${i}`}
                  className="grid grid-cols-[1fr_1px_1fr] border-b border-transparent"
                >
                  <DiffLine
                    patch={patch}
                    index={row.left}
                    selectable={selectable}
                    checked={row.left !== null && selected.has(row.left)}
                    side="left"
                    onToggle={toggleLine}
                  />
                  <div className="bg-edge" />
                  <DiffLine
                    patch={patch}
                    index={row.right}
                    selectable={selectable}
                    checked={row.right !== null && selected.has(row.right)}
                    side="right"
                    onToggle={toggleLine}
                  />
                </div>
              )
            })
          ) : (
            Array.from({ length: patch.lines.length - patch.startIndex }, (_, i) => {
              const idx = i + patch.startIndex
              const hunk = patch.hunks.get(idx)
              if (hunk) {
                return (
                  <DiffHunkHeader
                    key={`h-${idx}`}
                    headerLine={patch.lines[hunk.header]!}
                    hunk={hunk}
                    selectable={selectable}
                    allChecked={hunk.changes.every((c) => selected.has(c))}
                    onToggleHunk={toggleHunk}
                  />
                )
              }
              return (
                <DiffLine
                  key={`u-${idx}`}
                  patch={patch}
                  index={idx}
                  selectable={selectable}
                  checked={selected.has(idx)}
                  onToggle={toggleLine}
                />
              )
            })
          )}
        </div>

        {change && change.status !== 'U' && (
          <>
            <div className="h-px shrink-0 bg-edge" />
            <div className="flex shrink-0 items-center justify-between px-3 py-2.5">
              <div>
                {selected.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelected(new Set())}
                    className="h-9 rounded-md px-3 text-[13px] font-medium text-ink hover:bg-hover cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => onApply(Array.from(selected))}
                className="h-9 rounded-md bg-accent px-4 text-[13px] font-medium text-base hover:brightness-105 cursor-pointer"
              >
                {selected.size === 0
                  ? `${verb} file`
                  : `${verb} ${selected.size} ${selected.size === 1 ? 'line' : 'lines'}`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
