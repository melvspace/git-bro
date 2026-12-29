import type { Hunk, Patch } from '@git-bro/contracts'
import { Square, SquareCheck } from 'lucide-react'
import { hexAlpha, THEME_COLORS } from '../../utils/colors'

export function DiffHunkHeader({
  headerLine,
  hunk,
  selectable,
  allChecked,
  onToggleHunk,
}: {
  headerLine: string
  hunk: Hunk
  selectable: boolean
  allChecked: boolean
  onToggleHunk: (hunk: Hunk) => void
}) {
  return (
    <div className="flex items-center gap-2 bg-raised px-3 py-1">
      <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-blue select-text">
        {headerLine}
      </span>
      {selectable && (
        <button
          type="button"
          onClick={() => onToggleHunk(hunk)}
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded px-2 text-[12px] font-medium text-ink hover:bg-hover cursor-pointer"
        >
          {allChecked ? (
            <SquareCheck size={14} className="text-accent" />
          ) : (
            <Square size={14} className="text-muted" />
          )}
          <span>{allChecked ? 'Clear hunk' : 'Select hunk'}</span>
        </button>
      )}
    </div>
  )
}

export function DiffLine({
  patch,
  index,
  selectable,
  checked,
  side,
  onToggle,
}: {
  patch: Patch
  index: number | null
  selectable: boolean
  checked: boolean
  side?: 'left' | 'right'
  onToggle: (index: number) => void
}) {
  if (index === null) {
    return <div className="min-h-[22px] bg-base" />
  }

  const text = patch.lines[index] ?? ''
  const nums = patch.numbers[index] ?? { before: null, after: null }
  const isChanged = patch.changed(index)
  const color = isChanged
    ? text.startsWith('+')
      ? THEME_COLORS.green
      : THEME_COLORS.accent
    : THEME_COLORS.ink

  const bg = checked
    ? hexAlpha(color, 0.21)
    : isChanged
      ? hexAlpha(color, 0.08)
      : THEME_COLORS.base

  const interactive = selectable && isChanged

  return (
    <div
      onClick={interactive ? () => onToggle(index) : undefined}
      style={{ backgroundColor: bg }}
      className={[
        'flex items-start px-1.5 py-[2px] font-mono text-[12px] leading-[1.45]',
        interactive ? 'cursor-pointer hover:brightness-110' : '',
      ].join(' ')}
    >
      {selectable && (
        <span className="mt-[2px] inline-flex w-[18px] shrink-0 items-center justify-center">
          {isChanged ? (
            checked ? (
              <SquareCheck size={14} style={{ color }} />
            ) : (
              <Square size={14} style={{ color }} />
            )
          ) : null}
        </span>
      )}

      {side !== 'right' && (
        <span className="w-11 shrink-0 select-none pr-2 text-right text-muted tabular-nums">
          {nums.before ?? ''}
        </span>
      )}
      {side !== 'left' && (
        <span className="w-11 shrink-0 select-none pr-2 text-right text-muted tabular-nums">
          {nums.after ?? ''}
        </span>
      )}

      <span
        style={{ color }}
        className="min-w-0 flex-1 whitespace-pre-wrap break-all pl-2 select-text"
      >
        {text}
      </span>
    </div>
  )
}
