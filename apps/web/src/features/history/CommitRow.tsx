import {
  commitRevision,
  refRevision,
  type Commit,
  type GraphRow,
  type RepositorySnapshot,
} from '@git3/contracts'
import { ChevronDown, Copy, Ellipsis } from 'lucide-react'
import { memo } from 'react'
import { LabelChip } from '../../components/ui/LabelChip'
import { copyWithNotice } from '../../utils/paths'
import { RevisionHandle, type RevisionDropHandler } from '../revisions/RevisionHandle'
import { revisionColor, revisionIcon } from '../revisions/revision-visuals'
import { COMMIT_ROW_HEIGHT } from './CommitGraph'

export const CommitRow = memo(function CommitRow({
  repo,
  row,
  refs,
  selected,
  focusable,
  wideRefs,
  showAuthor,
  showDate,
  runCount,
  onCollapse,
  onSelect,
  onMenu,
  onRefMenu,
  onBranch,
  onDrop,
}: {
  repo: RepositorySnapshot
  row: GraphRow
  refs: readonly string[]
  selected: boolean
  focusable: boolean
  wideRefs: boolean
  showAuthor: boolean
  showDate: boolean
  runCount?: number
  onCollapse: (id: string) => void
  onSelect: (row: GraphRow) => void
  onMenu: (commit: Commit, pos: { x: number; y: number }) => void
  onRefMenu: (ref: string, pos: { x: number; y: number }) => void
  onBranch: (ref: string) => void
  onDrop: RevisionDropHandler
}) {
  const { commit } = row
  const subject = commit.subject || '(no commit message)'
  const info = `${commit.author} · ${commit.date} · ${commit.id.slice(0, 8)}`
  const countWidth = String(refs.length - 1).length + 1

  const badge = (refName: string) => {
    if (!repo.refs[refName]) return null

    const point = refRevision(repo, refName)

    return (
      <RevisionHandle
        key={refName}
        repoRoot={repo.root}
        revision={point}
        onDrop={onDrop}
        className="min-w-0"
      >
        <div
          title={point.label}
          className="flex min-w-0"
          onClick={(e) => {
            e.stopPropagation()
            onSelect(row)
          }}
          onDoubleClick={(e) => {
            e.stopPropagation()

            if (!point.tag) onBranch(refName)
          }}
          onContextMenu={(e) => {
            e.preventDefault()
            e.stopPropagation()
            onRefMenu(refName, { x: e.clientX, y: e.clientY })
          }}
        >
          <LabelChip
            label={point.label}
            icon={revisionIcon(point)}
            color={revisionColor(point)}
            maxWidth={180}
          />
        </div>
      </RevisionHandle>
    )
  }

  const more = (start: number) => {
    if (refs.length <= start) return null

    return (
      <span
        title={refs.slice(start).join('\n')}
        className="col-start-1 row-start-1 shrink-0 justify-self-start rounded bg-raised px-1 font-mono text-[11px] text-silver"
      >
        +{refs.length - start}
      </span>
    )
  }

  return (
    <RevisionHandle
      className="group/commit"
      repoRoot={repo.root}
      revision={commitRevision(commit)}
      onDrop={onDrop}
    >
      <div
        role="button"
        data-history-entry=""
        aria-current={selected ? 'true' : undefined}
        aria-description={info}
        tabIndex={focusable ? 0 : -1}
        onClick={() => onSelect(row)}
        onContextMenu={(e) => {
          e.preventDefault()
          onMenu(commit, { x: e.clientX, y: e.clientY })
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onSelect(row)
          }
        }}
        style={{ height: COMMIT_ROW_HEIGHT, paddingLeft: 'var(--graph-width)' }}
        className={[
          'group flex w-full cursor-pointer items-center transition-colors',
          selected
            ? 'bg-blue/15 shadow-[inset_3px_0_var(--color-blue)]'
            : 'group-hover/commit:bg-hover/50',
        ].join(' ')}
      >
        <div className="flex min-w-0 flex-1 items-center pl-(--commit-gutter)">
          {refs.length > 0 && (
            <div
              style={{ maxWidth: 'var(--ref-width)' }}
              className="mr-2 flex shrink-0 items-center gap-1 overflow-hidden"
            >
              {badge(refs[0]!)}
              {/* Share one shrinking slot so the subject stays put when +N replaces a badge. */}
              {refs.length > 1 && (
                <div
                  className="grid shrink-0 items-center overflow-hidden font-mono text-[11px]"
                  style={{
                    maxWidth: `max(${countWidth}ch + 8px, var(--ref-width) - 184px)`,
                  }}
                >
                  <div
                    className={`col-start-1 row-start-1 flex min-w-0 items-center gap-1 font-sans ${wideRefs ? '' : 'invisible'}`}
                  >
                    {badge(refs[1]!)}
                    {more(2)}
                  </div>
                  {!wideRefs && more(1)}
                </div>
              )}
            </div>
          )}

          <span
            title={`${subject}\n${info}`}
            className="min-w-0 flex-1 truncate text-[13px] text-ink"
          >
            {subject}
          </span>

          {showAuthor && (
            <span
              title={commit.author}
              className="w-[110px] shrink-0 truncate px-2.5 text-[12px] text-muted"
            >
              {commit.author}
            </span>
          )}

          {showDate && (
            <span
              className={[
                'shrink-0 font-mono text-[12px] text-muted tabular-nums group-hover/commit:invisible group-focus-within/commit:invisible',
                showAuthor ? '' : 'pl-2.5',
              ].join(' ')}
            >
              {commit.date}
            </span>
          )}

          <div className="w-3.5 shrink-0" />
        </div>
      </div>
      {runCount && (
        <button
          type="button"
          title={`Collapse ${runCount} commits`}
          aria-expanded
          tabIndex={focusable ? 0 : -1}
          style={{ left: 'var(--graph-width)' }}
          className="group/fold absolute inset-y-0 grid w-(--commit-gutter) cursor-pointer place-items-center text-muted hover:text-blue"
          onClick={() => onCollapse(commit.id)}
        >
          <ChevronDown
            size={20}
            className="rounded p-0.5 group-hover/fold:bg-hover"
          />
        </button>
      )}
      {showDate && (
        <div className="absolute inset-y-0 right-2 hidden items-center gap-1 group-hover/commit:flex group-focus-within/commit:flex">
          <button
            type="button"
            title="Copy commit hash"
            tabIndex={focusable ? 0 : -1}
            className="icon-button"
            onClick={() => void copyWithNotice(commit.id, 'Copied commit hash')}
          >
            <Copy size={14} />
          </button>
          <button
            type="button"
            title="Commit actions"
            aria-haspopup="menu"
            tabIndex={focusable ? 0 : -1}
            className="icon-button"
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect()
              onMenu(commit, { x: rect.left, y: rect.bottom })
            }}
          >
            <Ellipsis size={15} />
          </button>
        </div>
      )}
    </RevisionHandle>
  )
})
