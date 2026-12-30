import {
  applyConflictResolutions,
  type ConflictBlock,
  type ConflictSession,
  type Resolution,
} from '@git3/contracts'
import { ArrowLeft, ChevronLeft, ChevronRight, Check, Eye, Pencil, X } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useViewerShortcuts } from '../../components/ui/useViewerShortcuts'

const CONTEXT_LINES = 4
const CONFLICT_SPLIT_MIN_WIDTH = 640
const resolutions: readonly { choice: Resolution; label: string; key: string }[] = [
  { choice: 'current', label: 'Keep current', key: '1' },
  { choice: 'both', label: 'Keep both', key: '2' },
  { choice: 'incoming', label: 'Keep incoming', key: '3' },
]

function splitContentLines(text: string): string[] {
  if (text.length === 0) return []
  const raw = text.endsWith('\n') ? text.slice(0, -1) : text
  return raw.split('\n')
}

function getContextWindow(fullText: string, block: ConflictBlock) {
  const beforeAll = splitContentLines(fullText.slice(0, block.start))
  const afterAll = splitContentLines(fullText.slice(block.end))
  const beforeSlice = beforeAll.slice(-CONTEXT_LINES)
  const beforeStartLine = Math.max(1, block.line - beforeSlice.length)
  const afterSlice = afterAll.slice(0, CONTEXT_LINES)
  return { beforeSlice, beforeStartLine, afterSlice }
}

export function ConflictPane({
  session,
  initialChoices,
  onChoicesChange,
  backLabel = 'Graph',
  onClose,
  onSave,
}: {
  session: ConflictSession
  initialChoices?: (Resolution | null)[]
  onChoicesChange?: (choices: (Resolution | null)[]) => void
  backLabel?: string
  onClose: () => void
  onSave: (choices: Resolution[]) => void
}) {
  const { blocks } = session
  const containerRef = useRef<HTMLElement | null>(null)
  const [paneWidth, setPaneWidth] = useState(960)
  const [choices, setChoices] = useState<(Resolution | null)[]>(
    () => initialChoices ?? Array.from({ length: blocks.length }, () => null),
  )
  const [index, setIndex] = useState(() => Math.max(0, choices.indexOf(null)))
  const [preview, setPreview] = useState(() => !choices.includes(null))

  useLayoutEffect(() => {
    const el = containerRef.current

    if (!el) return

    const update = () => {
      if (el.clientWidth > 0) setPaneWidth(el.clientWidth)

      for (const body of el.querySelectorAll<HTMLElement>('[data-conflict-body]')) {
        const scroller = body.parentElement

        if (!scroller || scroller.clientHeight === 0) continue

        const contextSpace = Math.max(
          0,
          (scroller.clientHeight - body.offsetHeight) / 2,
        )
        scroller.scrollTop = Math.max(0, body.offsetTop - contextSpace)
      }
    }

    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)

    return () => observer.disconnect()
  }, [index, preview, paneWidth])

  useViewerShortcuts(containerRef, onClose)

  const resolvedCount = choices.filter((c) => c !== null).length
  const ready = resolvedCount === blocks.length
  const currentBlock = blocks[index] ?? blocks[0]!

  const context = useMemo(
    () => getContextWindow(session.text, currentBlock),
    [session.text, currentBlock],
  )

  const choose = (choice: Resolution, allRemaining = false) => {
    const next = choices.map((current, position) =>
      allRemaining ? (current ?? choice) : position === index ? choice : current,
    )

    setChoices(next)
    onChoicesChange?.(next)
    const following = next.indexOf(null, index + 1)
    const nextUnresolved = following < 0 ? next.indexOf(null) : following

    if (nextUnresolved < 0) {
      setPreview(true)
    } else {
      setIndex(nextUnresolved)
    }
  }

  useLayoutEffect(() => {
    const editor = containerRef.current

    if (editor && !editor.closest('[inert]')) editor.focus({ preventScroll: true })
  }, [session.path, preview])

  const previewLines = useMemo(() => {
    if (!preview || !ready) return []
    const text = applyConflictResolutions(
      { text: session.text, blocks: session.blocks },
      choices as Resolution[],
    )
    return splitContentLines(text)
  }, [preview, ready, session.text, session.blocks, choices])

  const renderSide = (choice: 'current' | 'incoming') => {
    const isCurrent = choice === 'current'
    const active = choices[index] === choice || choices[index] === 'both'
    const bodyLines = splitContentLines(
      isCurrent ? currentBlock.current : currentBlock.incoming,
    )
    const afterStartLine = currentBlock.line + Math.max(1, bodyLines.length)

    return (
      <div className="flex min-h-[82px] min-w-0 flex-1 flex-col">
        <div
          className={[
            'flex h-7 shrink-0 items-center gap-2 bg-raised px-3 text-[12px]',
            isCurrent ? 'text-blue' : 'text-green',
          ].join(' ')}
        >
          <span className="font-semibold">{isCurrent ? 'Current' : 'Incoming'}</span>
          <span className="min-w-0 flex-1 truncate text-silver">
            {isCurrent ? currentBlock.left : currentBlock.right}
          </span>
          {active && <Check size={14} className="shrink-0" />}
        </div>

        <div
          role="region"
          aria-label={isCurrent ? 'Current version' : 'Incoming version'}
          tabIndex={0}
          className="relative min-h-0 flex-1 overflow-auto bg-base py-2 font-mono text-[12.5px] leading-[1.55] select-text"
        >
          {context.beforeSlice.map((line, i) => (
            <div key={`b-${i}`} className="flex px-3 text-muted">
              <span className="w-9 shrink-0 select-none pr-3 text-right tabular-nums">
                {context.beforeStartLine + i}
              </span>
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                {line || ' '}
              </span>
            </div>
          ))}

          <div
            data-conflict-body=""
            className={[
              'my-0.5 border-l-2 py-0.5',
              isCurrent ? 'border-l-blue bg-blue/10' : 'border-l-green bg-green/10',
            ].join(' ')}
          >
            {bodyLines.length === 0 ? (
              <div className="flex px-3 text-muted italic">
                <span className="w-9 shrink-0 select-none pr-3 text-right tabular-nums">
                  {currentBlock.line}
                </span>
                <span>(empty)</span>
              </div>
            ) : (
              bodyLines.map((line, i) => (
                <div key={`c-${i}`} className="flex px-3 text-ink">
                  <span className="w-9 shrink-0 select-none pr-3 text-right text-muted tabular-nums">
                    {currentBlock.line + i}
                  </span>
                  <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                    {line || ' '}
                  </span>
                </div>
              ))
            )}
          </div>

          {context.afterSlice.map((line, i) => (
            <div key={`a-${i}`} className="flex px-3 text-muted">
              <span className="w-9 shrink-0 select-none pr-3 text-right tabular-nums">
                {afterStartLine + i}
              </span>
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                {line || ' '}
              </span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  const sideBySide = paneWidth >= CONFLICT_SPLIT_MIN_WIDTH

  return (
    <section
      ref={containerRef}
      aria-label="Conflict editor"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (preview || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return

        const resolution = resolutions.find((item) => item.key === event.key)

        if (!resolution) return

        event.preventDefault()
        choose(resolution.choice)
      }}
      className="flex h-full min-w-0 flex-1 flex-col overflow-y-auto bg-base outline-none"
    >
      <div className="flex h-[38px] shrink-0 items-center gap-1 bg-panel px-2">
        <button
          type="button"
          title={`Back to ${backLabel.toLowerCase()} (Esc)`}
          onClick={onClose}
          className="button-plain h-7 gap-1 px-2 text-[12px] text-silver"
        >
          <ArrowLeft size={14} />
          <span>{backLabel}</span>
        </button>

        <div className="h-4 w-px shrink-0 bg-edge" />

        <span
          title={session.path}
          className="min-w-0 flex-1 truncate px-1 text-left font-mono text-[12px] font-medium text-ink [direction:rtl]"
        >
          <bdi>{session.path}</bdi>
        </span>

        {ready && (
          <button
            type="button"
            onClick={() => setPreview((p) => !p)}
            className="button-plain h-7 px-2 text-[12px]"
          >
            {preview ? <Pencil size={14} /> : <Eye size={14} />}
            <span>{preview ? 'Edit choices' : 'Preview'}</span>
          </button>
        )}

        <button
          type="button"
          title="Close conflict editor"
          onClick={onClose}
          className="icon-button"
        >
          <X size={15} />
        </button>
      </div>

      <div className="h-px shrink-0 bg-edge" />

      {preview ? (
        <div
          role="region"
          aria-label="Resolved file"
          tabIndex={0}
          className="min-h-[90px] flex-1 overflow-auto bg-base py-3 font-mono text-[12.5px] leading-[1.55] select-text"
        >
          {previewLines.length === 0 ? (
            <div className="px-4 text-muted">(empty)</div>
          ) : (
            previewLines.map((line, i) => (
              <div key={`p-${i}`} className="flex px-3 text-ink">
                <span className="w-10 shrink-0 select-none pr-3 text-right text-muted tabular-nums">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                  {line || ' '}
                </span>
              </div>
            ))
          )}
        </div>
      ) : (
        <>
          <div className="flex h-9 shrink-0 items-center gap-0.5 border-b border-edge bg-panel px-1.5">
            <button
              type="button"
              title="Previous conflict"
              disabled={index <= 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="icon-button size-6"
            >
              <ChevronLeft size={16} />
            </button>
            <span
              aria-live="polite"
              title={`Conflict ${index + 1} of ${blocks.length} · Line ${currentBlock.line}`}
              className="min-w-0 truncate px-0.5 text-[12px] tabular-nums"
            >
              {paneWidth >= 485
                ? `Conflict ${index + 1} of ${blocks.length} · Line ${currentBlock.line}`
                : `${index + 1} / ${blocks.length}`}
            </span>
            <button
              type="button"
              title="Next conflict"
              disabled={index + 1 >= blocks.length}
              onClick={() => setIndex((i) => Math.min(blocks.length - 1, i + 1))}
              className="icon-button size-6"
            >
              <ChevronRight size={16} />
            </button>

            <div className="ml-auto flex shrink-0 items-center gap-0.5">
              {resolutions.map(({ choice, label, key }) => (
                <button
                  key={choice}
                  type="button"
                  aria-keyshortcuts={key}
                  aria-pressed={choices[index] === choice}
                  title={`${label} (${key})${!ready ? ' · Shift-click for all unresolved conflicts' : ''}`}
                  onClick={(event) => choose(choice, event.shiftKey && !ready)}
                  className={[
                    'button-plain h-7 px-1.5 text-[12px] aria-pressed:bg-hover',
                    choice === 'current'
                      ? 'text-blue'
                      : choice === 'incoming'
                        ? 'text-green'
                        : '',
                  ].join(' ')}
                >
                  <span>{paneWidth < 390 ? label.slice(5) : label}</span>
                  {paneWidth >= 610 && (
                    <kbd aria-hidden="true" className="shortcut px-1">
                      {key}
                    </kbd>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div
            className={
              sideBySide ? 'flex min-h-[82px] flex-1' : 'flex min-h-[165px] flex-1 flex-col'
            }
          >
            {renderSide('current')}
            <div
              className={['shrink-0 bg-edge', sideBySide ? 'h-full w-px' : 'h-px w-full'].join(
                ' ',
              )}
            />
            {renderSide('incoming')}
          </div>
        </>
      )}

      <div className="h-px shrink-0 bg-edge" />

      <div className="flex shrink-0 items-center justify-between gap-2 bg-panel px-3 py-2">
        <span role="status" className="text-[13px] text-muted">
          {preview ? 'Result preview' : `${resolvedCount} of ${blocks.length} resolved`}
        </span>
        {blocks.length > 1 && !ready && paneWidth >= 580 && (
          <span className="text-[12px] text-muted">Shift-click to resolve all remaining</span>
        )}
        <button
          type="button"
          disabled={!ready}
          title={!ready ? 'Choose a resolution for every conflict first' : undefined}
          onClick={() => {
            if (ready) onSave(choices as Resolution[])
          }}
          className="button-primary"
        >
          Save and stage
        </button>
      </div>
    </section>
  )
}
