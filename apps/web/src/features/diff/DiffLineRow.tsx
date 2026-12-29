import type { Hunk, Patch } from '@git3/contracts'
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
    <div className="flex items-center gap-2 border-y border-edge bg-raised/90 px-3 py-1">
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
  wrap,
  onToggle,
}: {
  patch: Patch
  index: number | null
  selectable: boolean
  checked: boolean
  side?: 'left' | 'right'
  wrap?: boolean
  onToggle: (index: number) => void
}) {
  if (index === null) {
    return <div className="min-h-[22px] bg-base" />
  }

  const raw = patch.lines[index] ?? ''
  const nums = patch.numbers[index] ?? { before: null, after: null }
  const isChanged = patch.changed(index)
  const isAddition = isChanged && raw.startsWith('+')
  const displayCode =
    isChanged || raw.startsWith(' ') ? raw.slice(1) : raw

  const barColor = isChanged
    ? isAddition
      ? '#3fb950'
      : '#f85149'
    : 'transparent'

  const bg = checked
    ? hexAlpha(isAddition ? '#3fb950' : '#f85149', 0.24)
    : isChanged
      ? hexAlpha(isAddition ? '#3fb950' : '#f85149', 0.1)
      : THEME_COLORS.base

  const interactive = selectable && isChanged

  return (
    <div
      onClick={interactive ? () => onToggle(index) : undefined}
      style={{
        backgroundColor: bg,
        borderLeft: `3px solid ${barColor}`,
      }}
      className={[
        'flex items-start px-2 py-[2px] font-mono text-[12.5px] leading-[1.55]',
        interactive ? 'cursor-pointer hover:brightness-110' : '',
      ].join(' ')}
    >
      {selectable && (
        <span className="mt-[3px] inline-flex w-[18px] shrink-0 items-center justify-center">
          {isChanged ? (
            checked ? (
              <SquareCheck size={14} style={{ color: barColor }} />
            ) : (
              <Square size={14} style={{ color: barColor }} />
            )
          ) : null}
        </span>
      )}

      {side !== 'right' && (
        <span className="w-10 shrink-0 select-none pr-2 text-right text-muted tabular-nums">
          {nums.before ?? ''}
        </span>
      )}
      {side !== 'left' && (
        <span className="w-10 shrink-0 select-none pr-2 text-right text-muted tabular-nums">
          {nums.after ?? ''}
        </span>
      )}

      <span
        className={[
          'min-w-0 flex-1 pl-2 text-ink select-text',
          wrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre',
        ].join(' ')}
      >
        {displayCode}
      </span>
    </div>
  )
}
