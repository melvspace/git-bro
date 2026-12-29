import {
  applyConflictResolutions,
  type ConflictSession,
  type Resolution,
} from '@git-bro/contracts'
import {
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleCheck,
  Combine,
  Eye,
  Pencil,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'

export function ConflictModal({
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

  const resolvedCount = choices.filter((c) => c !== null).length
  const ready = resolvedCount === blocks.length
  const currentBlock = blocks[index]!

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="flex h-full w-full max-w-[1200px] flex-col overflow-hidden rounded-lg border border-border bg-panel shadow-2xl">
        <div className="flex h-11 shrink-0 items-center gap-2 pl-4 pr-2">
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">
            {session.path}
          </span>
          {ready && (
            <button
              type="button"
              onClick={() => setPreview((p) => !p)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-ink hover:bg-hover cursor-pointer"
            >
              {preview ? <Pencil size={15} /> : <Eye size={15} />}
              <span>{preview ? 'Edit choices' : 'Preview'}</span>
            </button>
          )}
          <button
            type="button"
            title="Cancel"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink cursor-pointer"
          >
            <X size={17} />
          </button>
        </div>

        <div className="h-px shrink-0 bg-edge" />

        {preview ? (
          <pre className="min-h-0 flex-1 overflow-auto bg-base p-4 font-mono text-[12px] leading-[1.45] text-ink select-text whitespace-pre-wrap break-words">
            {previewText.length === 0 ? '(empty)' : previewText}
          </pre>
        ) : (
          <>
            <div className="flex h-10 shrink-0 items-center gap-1 border-b border-edge px-1.5">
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

        <div className="flex shrink-0 items-center justify-between px-3.5 py-2.5">
          <span className="text-[13px] text-muted">
            {preview ? 'Result preview' : `${resolvedCount} of ${blocks.length} resolved`}
          </span>
          <button
            type="button"
            disabled={!ready}
            onClick={() => {
              if (ready) onSave(choices as Resolution[])
            }}
            className="h-9 rounded-md bg-accent px-4 text-[13px] font-medium text-base hover:brightness-105 disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            Save and stage
          </button>
        </div>
      </div>
    </div>
  )
}
