import type { Commit } from '@git3/contracts'
import { ChevronRight } from 'lucide-react'
import { COMMIT_ROW_HEIGHT } from './CommitGraph'
import type { LaneRun } from './lane-runs'

export function CollapsedLane({
  run,
  selected,
  focusable,
  onExpand,
}: {
  run: LaneRun
  selected: Commit | null
  focusable: boolean
  onExpand: (id: string) => void
}) {
  const { first, last, count } = run
  const label = `Expand ${count} commits`
  const range = first.date === last.date ? first.date : `${last.date} to ${first.date}`

  return (
    <button
      type="button"
      data-history-entry=""
      aria-current={selected ? 'true' : undefined}
      aria-expanded={false}
      aria-label={label}
      title={`${label} · ${range}\n${first.subject}\n…\n${last.subject}`}
      tabIndex={focusable ? 0 : -1}
      onClick={() => onExpand(first.id)}
      style={{ height: COMMIT_ROW_HEIGHT, paddingLeft: 'var(--graph-width)' }}
      className={[
        'flex w-full cursor-pointer items-center pr-3 text-left',
        selected ? 'bg-blue/15 shadow-[inset_3px_0_var(--color-blue)]' : 'hover:bg-hover/50',
      ].join(' ')}
    >
      <span className="grid w-(--commit-gutter) shrink-0 place-items-center">
        <ChevronRight className="text-blue" size={16} />
      </span>
      <span className="shrink-0 text-[12px] font-semibold text-blue">
        {count} commits
      </span>
      <span className="ml-3 min-w-0 truncate text-[12px] text-muted">
        {(selected ?? first).subject}
      </span>
    </button>
  )
}
