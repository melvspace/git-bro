import { Patch, type Change } from '@git3/contracts'
import type { SelectedLineRange } from '@pierre/diffs'
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy,
  Rows2,
  WrapText,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  useViewerShortcuts,
  type ViewerNavigation,
} from '../../components/ui/useViewerShortcuts'
import { usePreferencesStore } from '../../state/preferences-store'
import { copyWithNotice } from '../../utils/paths'
import { mapRangeToPatchIndices } from './patch-selection'
import { PierreDiffView } from './PierreDiffView'

export function DiffPane({
  path,
  diff,
  change,
  backLabel = 'Graph',
  onClose,
  onApply,
  navigation,
}: {
  path: string
  diff: string
  change?: Change
  backLabel?: string
  onClose: () => void
  onApply: (selectedLines: number[]) => void
  navigation?: ViewerNavigation
}) {
  const containerRef = useRef<HTMLElement | null>(null)
  const patch = useMemo(() => new Patch(diff), [diff])

  const [selectedRange, setSelectedRange] = useState<SelectedLineRange | null>(null)
  const selected = useMemo(
    () => mapRangeToPatchIndices(patch, selectedRange),
    [patch, selectedRange],
  )
  const preview = useMemo(
    () => (patch.truncated ? patch.lines.join('\n') : diff),
    [diff, patch],
  )
  const [split, setSplit] = useState<boolean>(
    () => usePreferencesStore.getState().getInt('splitDiff') === 1,
  )
  const [wrapPref, setWrapPref] = useState<boolean | null>(() => {
    const saved = usePreferencesStore.getState().getInt('wrapDiff')
    return saved === null ? null : saved === 1
  })
  const [paneWidth, setPaneWidth] = useState(800)

  useEffect(() => {
    setSelectedRange(null)
  }, [path, diff, change?.staged])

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

  useViewerShortcuts(
    containerRef,
    onClose,
    navigation,
  )

  const selectable = change?.status === 'M' && patch.selectable
  const verb = change?.staged ? 'Unstage' : 'Stage'
  const sideBySide = split && paneWidth >= 600
  const wrap = wrapPref ?? (paneWidth < 560 || (sideBySide && paneWidth < 1100))
  const hasText = patch.hunks.size > 0
  const contextOnly = selectedRange !== null && selected.size === 0
  const canMove = change && change.status !== 'U'
  const stageNext = !selectedRange && navigation?.stageNext

  const toggleLayout = () => {
    setSplit(!split)
    usePreferencesStore.getState().save('splitDiff', split ? 0 : 1)
  }

  const toggleWrap = () => {
    const next = !wrap
    setWrapPref(next)
    usePreferencesStore.getState().save('wrapDiff', next ? 1 : 0)
  }

  return (
    <section
      ref={containerRef}
      aria-label="File diff"
      className="flex h-full min-w-0 flex-1 flex-col bg-base"
    >
      <div className="desktop-toolbar flex h-[38px] shrink-0 items-center bg-panel">
        <button
          type="button"
          title={`Back to ${backLabel.toLowerCase()} (Esc)`}
          onClick={onClose}
          className="button-plain gap-1 px-2.5 text-[12px] text-silver"
        >
          <ArrowLeft size={14} />
          <span>{backLabel}</span>
        </button>

        <div className="h-4 w-px shrink-0 bg-edge" />

        <span
          title={path}
          className="min-w-0 flex-1 truncate pl-1 text-left font-mono text-[12px] font-medium select-text [direction:rtl]"
        >
          <bdi>{path}</bdi>
        </span>

        <button
          type="button"
          title="Copy file path"
          onClick={() => {
            void copyWithNotice(path, 'Copied path')
          }}
          className="icon-button w-8"
        >
          <Copy size={13} />
        </button>

        {paneWidth > 520 && hasText && (
          <span className="flex shrink-0 items-center gap-2 px-1 font-mono text-[12px] tabular-nums">
            <span className="text-green">+{patch.insertions}</span>
            <span className="text-accent">-{patch.deletions}</span>
          </span>
        )}

        {hasText && (
          <button
            type="button"
            title={wrap ? 'Disable line wrap' : 'Wrap long lines'}
            aria-pressed={wrap}
            onClick={toggleWrap}
            className="icon-button w-8 aria-pressed:bg-raised aria-pressed:text-accent"
          >
            <WrapText size={14} />
          </button>
        )}

        {paneWidth >= 600 && hasText && (
          <button
            type="button"
            title={sideBySide ? 'Switch to unified view' : 'Switch to side-by-side view'}
            onClick={toggleLayout}
            className="button-plain px-2.5 text-[12px]"
          >
            {sideBySide ? <Rows2 size={14} /> : <Columns2 size={14} />}
            <span>{sideBySide ? 'Unified' : 'Side by side'}</span>
          </button>
        )}

        <button type="button" title="Close diff" onClick={onClose} className="icon-button w-8">
          <X size={15} />
        </button>
      </div>

      <div className="h-px shrink-0 bg-edge" />

      {patch.truncated && (
        <div className="shrink-0 border-b border-edge bg-raised px-4 py-2 text-[12px] text-muted">
          Preview stopped at a long line or 50,000 lines.{' '}
          {change && 'Partial staging is disabled.'}
        </div>
      )}

      <div
        role="region"
        aria-label={path}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-auto bg-base"
      >
        {patch.truncated && !hasText ? (
          <div className="flex min-h-full items-center justify-center p-4 text-center text-muted">
            Open this file in your editor to review the changes.
          </div>
        ) : (
          <PierreDiffView
            diff={preview}
            patch={patch}
            sideBySide={sideBySide}
            wrap={wrap}
            selectable={selectable}
            staged={change?.staged ?? false}
            selectedRange={selectedRange}
            onSelectRange={setSelectedRange}
            onStageIndices={onApply}
          />
        )}
      </div>

      {(canMove || navigation) && (
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-edge bg-panel px-2.5 py-2">
          {selectedRange ? (
            <button
              type="button"
              onClick={() => setSelectedRange(null)}
              className="button-plain px-2"
            >
              Clear selection
            </button>
          ) : selectable && (!navigation || paneWidth >= 540) ? (
            <span className="min-w-[110px] flex-1 text-[12px] text-muted">
              {paneWidth < 480 || (navigation && paneWidth < 740)
                ? 'Select changes by line number.'
                : `Click or drag line numbers to select lines, or ${verb.toLowerCase()} a hunk inline`}
            </span>
          ) : null}

          {navigation && !selectedRange && (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                title="Previous file (Alt+Left)"
                aria-keyshortcuts="Alt+ArrowLeft"
                disabled={!navigation.previous}
                onClick={navigation.previous}
                className="icon-button w-8"
              >
                <ChevronLeft size={16} />
              </button>
              <span role="status" className="text-[12px] text-silver tabular-nums">
                {navigation.index + 1} / {navigation.count}
              </span>
              <button
                type="button"
                title="Next file (Alt+Right)"
                aria-keyshortcuts="Alt+ArrowRight"
                disabled={!navigation.next}
                onClick={navigation.next}
                className="icon-button w-8"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}

          {canMove && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={contextOnly}
                title={contextOnly ? 'Select added or removed lines' : undefined}
                onClick={() => onApply(Array.from(selected))}
                className={
                  stageNext && paneWidth >= 400
                    ? 'button-plain px-2'
                    : 'button-primary whitespace-nowrap'
                }
              >
                {contextOnly
                  ? 'No changed lines'
                  : selected.size === 0
                    ? `${verb} file`
                    : `${verb} ${selected.size} ${selected.size === 1 ? 'line' : 'lines'}`}
              </button>
              {stageNext && (
                <button
                  type="button"
                  title={`${verb} file and open the next file`}
                  onClick={stageNext}
                  className={paneWidth >= 400 ? 'button-primary' : 'button-primary w-8 px-0'}
                >
                  {paneWidth >= 400 && `${verb} & next`}
                  <ArrowRight size={15} />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
