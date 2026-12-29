import {
  applyConflictResolutions,
  type ConflictSession,
  type Resolution,
} from '@git-bro/contracts'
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
import { useEffect, useMemo, useState } from 'react'

export function ConflictPane({
  session,
  onClose,
  onSave,
}: {
  session: ConflictSession
  onClose: () => void
  onSave: (choices: Resolution[]) => void
}) {
  const { blocks } = session
  const [choices, setChoices] = useState<Array<Resolution | null>>(() =>
    Array.from({ length: blocks.length }, () => null),
  )
  const [index, setIndex] = useState(0)
  const [preview, setPreview] = useState(false)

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

  const previewText = useMemo(() => {
    if (!preview || !ready) return ''
    return applyConflictResolutions(
      { text: session.text, blocks: session.blocks },
      choices as Resolution[],
    )
  }, [preview, ready, session.text, session.blocks, choices])

  const renderSide = (choice: 'current' | 'incoming') => {
    const isCurrent = choice === 'current'
    const active = choices[index] === choice || choices[index] === 'both'
    const content = isCurrent ? currentBlock.current : currentBlock.incoming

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

        <pre className="min-h-0 flex-1 overflow-auto bg-base p-3.5 font-mono text-[12px] leading-[1.45] text-ink select-text whitespace-pre-wrap break-words">
          {content.length === 0 ? '(empty)' : content}
        </pre>
      </div>
    )
  }

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col bg-base">
      <div className="flex h-9 shrink-0 items-center gap-1.5 bg-panel px-2">
        <button
          type="button"
          title="Back to commit graph"
          onClick={onClose}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded px-2 text-[12px] font-medium text-muted hover:bg-hover hover:text-ink cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Graph</span>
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
        <pre className="min-h-0 flex-1 overflow-auto bg-base p-4 font-mono text-[12px] leading-[1.45] text-ink select-text whitespace-pre-wrap break-words">
          {previewText.length === 0 ? '(empty)' : previewText}
        </pre>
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

          <div className="flex min-h-0 flex-1 flex-col md:flex-row">
            {renderSide('current')}
            <div className="h-px w-full shrink-0 bg-edge md:h-full md:w-px" />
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
          className="h-8 rounded-md bg-accent px-4 text-[13px] font-medium text-base hover:brightness-105 disabled:opacity-40 cursor-pointer disabled:cursor-default"
        >
          Save and stage
        </button>
      </div>
    </section>
  )
}
