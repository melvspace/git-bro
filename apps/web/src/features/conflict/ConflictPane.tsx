import {
  applyConflictResolutions,
  type ConflictBlock,
  type ConflictSession,
  type Resolution,
} from '@git3/contracts'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleCheck,
  Combine,
  Eye,
  Pencil,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

const CONTEXT_LINES = 4
const CONFLICT_SPLIT_MIN_WIDTH = 640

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
  backLabel = 'Graph',
  onClose,
  onSave,
}: {
  session: ConflictSession
  backLabel?: string
  onClose: () => void
  onSave: (choices: Resolution[]) => void
}) {
  const { blocks } = session
  const containerRef = useRef<HTMLElement | null>(null)
  const [paneWidth, setPaneWidth] = useState(960)
  const [choices, setChoices] = useState<Array<Resolution | null>>(() =>
    Array.from({ length: blocks.length }, () => null),
  )
  const [index, setIndex] = useState(0)
  const [preview, setPreview] = useState(false)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = () => {
      if (el.clientWidth > 0) setPaneWidth(el.clientWidth)
    }
    update()
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) setPaneWidth(entry.contentRect.width)
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    setChoices(Array.from({ length: session.blocks.length }, () => null))
    setIndex(0)
    setPreview(false)
  }, [session.path, session.originalHash, session.blocks.length])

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

  const resolvedCount = choices.filter((c) => c !== null).length
  const ready = resolvedCount === blocks.length
  const currentBlock = blocks[index] ?? blocks[0]!

  const context = useMemo(
    () => getContextWindow(session.text, currentBlock),
    [session.text, currentBlock],
  )

  const choose = (choice: Resolution) => {
    const next = [...choices]
    next[index] = choice
    setChoices(next)
    const nextUnresolved = next.indexOf(null)
    if (nextUnresolved < 0) {
      setPreview(true)
    } else {
      setIndex(nextUnresolved)
    }
  }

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
    const bodyLines = splitContentLines(isCurrent ? currentBlock.current : currentBlock.incoming)
    const afterStartLine = currentBlock.line + Math.max(1, bodyLines.length)

    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex h-9 shrink-0 items-center justify-between gap-2 bg-raised pl-3.5 pr-1.5">
          <span
            className={[
              'truncate text-[13px] font-medium',
              isCurrent ? 'text-blue' : 'text-green',
            ].join(' ')}
          >
            {isCurrent ? currentBlock.left : currentBlock.right}
          </span>
          <button
            type="button"
            onClick={() => choose(choice)}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-ink hover:bg-hover cursor-pointer"
          >
            {active ? (
              <CircleCheck size={15} className="text-accent" />
            ) : (
              <Circle size={15} className="text-muted" />
            )}
            <span>{isCurrent ? 'Keep current' : 'Keep incoming'}</span>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto bg-base py-2 font-mono text-[12.5px] leading-[1.55] select-text">
          {context.beforeSlice.map((line, i) => (
            <div key={`b-${i}`} className="flex px-3 text-muted/75">
              <span className="w-9 shrink-0 select-none pr-3 text-right tabular-nums">
                {context.beforeStartLine + i}
              </span>
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">{line || ' '}</span>
            </div>
          ))}

          <div
            className={[
              'my-0.5 border-l-2 py-0.5',
              isCurrent
                ? 'border-l-blue bg-blue/10'
                : 'border-l-green bg-green/10',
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
            <div key={`a-${i}`} className="flex px-3 text-muted/75">
              <span className="w-9 shrink-0 select-none pr-3 text-right tabular-nums">
                {afterStartLine + i}
              </span>
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">{line || ' '}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  const sideBySide = paneWidth >= CONFLICT_SPLIT_MIN_WIDTH

  return (
    <section ref={containerRef} className="flex h-full min-w-0 flex-1 flex-col bg-base">
      <div className="flex h-9 shrink-0 items-center gap-1.5 bg-panel px-2">
        <button
          type="button"
          title={`Back to ${backLabel.toLowerCase()} (Esc)`}
          onClick={onClose}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded px-2 text-[12px] font-medium text-muted hover:bg-hover hover:text-ink cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>{backLabel}</span>
        </button>

        <div className="h-4 w-px shrink-0 bg-edge" />

        <span
          title={session.path}
          className="min-w-0 flex-1 truncate px-1 font-mono text-[12px] font-medium text-ink"
        >
          {session.path}
        </span>

        {ready && (
          <button
            type="button"
            onClick={() => setPreview((p) => !p)}
            className="inline-flex h-7 items-center gap-1.5 rounded px-2 text-[12px] font-medium text-ink hover:bg-hover cursor-pointer"
          >
            {preview ? <Pencil size={14} /> : <Eye size={14} />}
            <span>{preview ? 'Edit choices' : 'Preview'}</span>
          </button>
        )}

        <button
          type="button"
          title="Close conflict editor"
          onClick={onClose}
          className="inline-flex h-7 w-7 items-center justify-center rounded text-muted hover:bg-hover hover:text-ink cursor-pointer"
        >
          <X size={15} />
        </button>
      </div>

      <div className="h-px shrink-0 bg-edge" />

      {preview ? (
        <div className="min-h-0 flex-1 overflow-auto bg-base py-3 font-mono text-[12.5px] leading-[1.55] select-text">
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
          <div className="flex h-10 shrink-0 items-center gap-1 border-b border-edge bg-panel px-1.5">
            <button
              type="button"
              title="Previous conflict"
              disabled={index <= 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded text-muted hover:bg-hover hover:text-ink disabled:opacity-35 cursor-pointer disabled:cursor-default"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="min-w-0 flex-1 truncate px-1 text-[13px] text-ink">
              Conflict {index + 1} of {blocks.length} · Line {currentBlock.line}
            </span>
            <button
              type="button"
              title="Next conflict"
              disabled={index + 1 >= blocks.length}
              onClick={() => setIndex((i) => Math.min(blocks.length - 1, i + 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded text-muted hover:bg-hover hover:text-ink disabled:opacity-35 cursor-pointer disabled:cursor-default"
            >
              <ChevronRight size={16} />
            </button>
            <button
              type="button"
              onClick={() => choose('both')}
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-ink hover:bg-hover cursor-pointer"
            >
              <Combine size={15} />
              <span>Keep both</span>
            </button>
          </div>

          <div className={['flex min-h-0 flex-1', sideBySide ? 'flex-row' : 'flex-col'].join(' ')}>
            {renderSide('current')}
            <div
              className={[
                'shrink-0 bg-edge',
                sideBySide ? 'h-full w-px' : 'h-px w-full',
              ].join(' ')}
            />
            {renderSide('incoming')}
          </div>
        </>
      )}

      <div className="h-px shrink-0 bg-edge" />

      <div className="flex shrink-0 items-center justify-between bg-panel px-3.5 py-2">
        <span className="text-[13px] text-muted">
          {preview ? 'Result preview' : `${resolvedCount} of ${blocks.length} resolved`}
        </span>
        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            if (ready) onSave(choices as Resolution[])
          }}
          className="h-8 rounded-md bg-accent px-4 text-[13px] font-medium text-base hover:brightness-105 disabled:border disabled:border-border disabled:bg-raised disabled:text-muted disabled:hover:brightness-100 cursor-pointer disabled:cursor-default"
        >
          Save and stage
        </button>
      </div>
    </section>
  )
}
