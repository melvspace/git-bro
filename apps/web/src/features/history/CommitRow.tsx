import {
  commitRevision,
  refRevision,
  type Commit,
  type GraphGeometry,
  type GraphRow,
  type RepositorySnapshot,
} from '@git-bro/contracts'
import { LabelChip } from '../../components/ui/LabelChip'
import { RevisionHandle, type RevisionDropHandler } from '../revisions/RevisionHandle'
import { revisionColor, revisionIcon } from '../revisions/revision-visuals'
import { COMMIT_ROW_HEIGHT, GraphLaneSvg, rowTintStyle } from './GraphCanvasRow'

export function CommitRow({
  repo,
  row,
  refs,
  geometry,
  graphOffset,
  selected,
  showAuthor,
  showDate,
  onSelect,
  onMenu,
  onRefMenu,
  onBranch,
  onDrop,
}: {
  repo: RepositorySnapshot
  row: GraphRow
  refs: readonly string[]
  geometry: GraphGeometry | null
  graphOffset: number
  selected: boolean
  showAuthor: boolean
  showDate: boolean
  onSelect: (row: GraphRow) => void
  onMenu: (commit: Commit, pos: { x: number; y: number }) => void
  onRefMenu: (ref: string, pos: { x: number; y: number }) => void
  onBranch: (ref: string) => void
  onDrop: RevisionDropHandler
}) {
  const { commit } = row
  const visibleRefCount = Math.min(2, refs.length)
  const overflowCount = refs.length - visibleRefCount
  const head = commit.id === repo.head

  return (
    <RevisionHandle
      repoRoot={repo.root}
      revision={commitRevision(commit)}
      onDrop={onDrop}
    >
      <div
        role="button"
        tabIndex={0}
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
        style={{ height: COMMIT_ROW_HEIGHT }}
        className={[
          'group flex w-full items-center cursor-pointer transition-colors',
          selected ? 'bg-edge' : 'bg-base hover:bg-hover/40',
        ].join(' ')}
      >
        {geometry && (
          <GraphLaneSvg row={row} geometry={geometry} head={head} offset={graphOffset} />
        )}

        <div
          style={
            geometry
              ? {
                  ...rowTintStyle(row, selected),
                  height: COMMIT_ROW_HEIGHT - 8,
                }
              : undefined
          }
          className={[
            'flex min-w-0 flex-1 items-center',
            geometry ? 'pl-2' : 'pl-3',
          ].join(' ')}
        >
          {refs.length > 0 && (
            <div className="mr-1.5 flex max-w-[65%] shrink-0 items-center gap-1.5 overflow-hidden">
              {refs.slice(0, visibleRefCount).map((refName) => {
                if (!repo.refs[refName]) return null
                const point = refRevision(repo, refName)
                return (
                  <RevisionHandle
                    key={refName}
                    repoRoot={repo.root}
                    revision={point}
                    onDrop={onDrop}
                  >
                    <div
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
                        maxWidth={166}
                      />
                    </div>
                  </RevisionHandle>
                )
              })}
              {overflowCount > 0 && (
                <span
                  title={refs.slice(visibleRefCount).join('\n')}
                  className="shrink-0 font-mono text-[11px] text-muted"
                >
                  +{overflowCount}
                </span>
              )}
            </div>
          )}

          <span
            title={commit.subject}
            className="min-w-0 flex-1 truncate text-[13px] text-ink"
          >
            {commit.subject}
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
                'shrink-0 font-mono text-[12px] text-muted tabular-nums',
                showAuthor ? '' : 'pl-2.5',
              ].join(' ')}
            >
              {commit.date}
            </span>
          )}

          <div className="w-3.5 shrink-0" />
        </div>
      </div>
    </RevisionHandle>
  )
}
