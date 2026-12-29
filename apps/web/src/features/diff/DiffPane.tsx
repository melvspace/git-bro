import { Patch, type Change, type Hunk } from '@git-bro/contracts'
import { ArrowLeft, Columns2, Rows2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { usePreferencesStore } from '../../state/preferences-store'
import { DiffHunkHeader, DiffLine } from './DiffLineRow'

export function DiffPane({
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
  const containerRef = useRef<HTMLElement | null>(null)
  const patch = useMemo(() => new Patch(diff), [diff])
  const [selected, setSelected] = useState<Set<number>>(() => new Set())
  const [split, setSplit] = useState<boolean>(
    () => usePreferencesStore.getState().getInt('splitDiff') === 1,
  )
  const [paneWidth, setPaneWidth] = useState(800)

  useEffect(() => {
    setSelected(new Set())
  }, [path, diff])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) setPaneWidth(entry.contentRect.width)
      }
    })
    observer.observe(el)
    if (el.clientWidth > 0) setPaneWidth(el.clientWidth)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const selectable = change?.status === 'M' && patch.selectable
  const verb = change?.staged ? 'Unstage' : 'Stage'
  const sideBySide = split && paneWidth >= 600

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
        if (allSelected) next.delete(idx)
        else next.add(idx)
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
    <section ref={containerRef} className="flex h-full min-w-0 flex-1 flex-col bg-base">
      <div className="flex h-9 shrink-0 items-center gap-1.5 bg-panel px-2">
        <button
          type="button"
          title="Back to commit graph (Esc)"
          onClick={onClose}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded px-2 text-[12px] font-medium text-muted hover:bg-hover hover:text-ink cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Graph</span>
        </button>

        <div className="h-4 w-px shrink-0 bg-edge" />

        <span
          title={path}
          className="min-w-0 flex-1 truncate px-1 font-mono text-[12px] font-medium text-ink"
        >
          {path}
        </span>

        {paneWidth > 520 && patch.hunks.size > 0 && (
          <span className="flex shrink-0 items-center gap-2 pr-1 font-mono text-[12px] tabular-nums">
            <span className="text-green">+{patch.insertions}</span>
            <span className="text-accent">-{patch.deletions}</span>
          </span>
        )}

        {paneWidth >= 600 && (
          <button
            type="button"
            onClick={toggleLayout}
            className="inline-flex h-7 items-center gap-1.5 rounded px-2 text-[12px] font-medium text-ink hover:bg-hover cursor-pointer"
          >
            {sideBySide ? <Rows2 size={14} /> : <Columns2 size={14} />}
            <span>{sideBySide ? 'Unified' : 'Side by side'}</span>
          </button>
        )}

        <button
          type="button"
          title="Close diff"
          onClick={onClose}
          className="inline-flex h-7 w-7 items-center justify-center rounded text-muted hover:bg-hover hover:text-ink cursor-pointer"
        >
          <X size={15} />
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
              <div key={`s-${i}`} className="grid grid-cols-[1fr_1px_1fr]">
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
          <div className="flex shrink-0 items-center justify-between bg-panel px-3 py-2">
            <div>
              {selected.size > 0 && (
                <button
                  type="button"
                  onClick={() => setSelected(new Set())}
                  className="h-8 rounded-md px-3 text-[13px] font-medium text-ink hover:bg-hover cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onApply(Array.from(selected))}
              className="h-8 rounded-md bg-accent px-4 text-[13px] font-medium text-base hover:brightness-105 cursor-pointer"
            >
              {selected.size === 0
                ? `${verb} file`
                : `${verb} ${selected.size} ${selected.size === 1 ? 'line' : 'lines'}`}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
