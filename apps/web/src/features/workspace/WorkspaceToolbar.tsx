import { refRevision, type RepositorySnapshot, type Revision } from '@git3/contracts'
import {
  Archive,
  ArrowDown,
  ArrowUp,
  CloudDownload,
  FileDiff,
  GitBranchPlus,
  GitGraph,
  PanelLeft,
  PanelRight,
  RefreshCw,
  Tag,
  type LucideIcon,
} from 'lucide-react'

export const COMPACT_TOOLBAR_WIDTH = 910
export const SINGLE_PANE_WIDTH = 680

export function WorkspaceToolbar({
  repo,
  width,
  refsOpen,
  changesSelected,
  detailsKind,
  centerOpen,
  showDetails,
  onToggleRefs,
  onFetch,
  onPull,
  onPush,
  onNewBranch,
  onNewTag,
  onStash,
  onShowGraph,
  onShowChanges,
  onRefresh,
  onToggleDetails,
}: {
  repo: RepositorySnapshot
  width: number
  refsOpen: boolean
  changesSelected: boolean
  detailsKind: 'changes' | 'commit' | 'compare'
  centerOpen: boolean
  showDetails: boolean
  onToggleRefs: () => void
  onFetch: () => void
  onPull: () => void
  onPush: (source: Revision) => void
  onNewBranch: () => void
  onNewTag: () => void
  onStash: () => void
  onShowGraph: () => void
  onShowChanges: () => void
  onRefresh: () => void
  onToggleDetails: () => void
}) {
  const compact = width < COMPACT_TOOLBAR_WIDTH
  const single = width < SINGLE_PANE_WIDTH

  const renderTool = (
    label: string,
    Icon: LucideIcon,
    onClick?: () => void,
    options?: {
      badge?: number
      active?: boolean
      alert?: boolean
      showWideBadge?: boolean
    },
  ) => {
    const disabled = !onClick
    const badge = options?.badge ?? 0
    const active = options?.active ?? false
    const alert = options?.alert ?? false

    if (compact) {
      return (
        <button
          type="button"
          title={badge > 0 && options?.showWideBadge ? `${label} (${badge})` : label}
          aria-pressed={options?.active !== undefined ? active : undefined}
          disabled={disabled}
          onClick={onClick}
          className={[
            'inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-md px-2 hover:bg-hover disabled:opacity-35 cursor-pointer disabled:cursor-default',
            active ? 'bg-raised text-ink' : 'text-muted hover:text-ink',
          ].join(' ')}
        >
          <Icon size={16} className={alert ? 'text-accent' : active ? 'text-accent' : undefined} />
          {badge > 0 && (
            <span
              className={[
                'font-mono text-[11px] font-semibold tabular-nums',
                alert ? 'text-accent' : 'text-ink',
              ].join(' ')}
            >
              {badge}
            </span>
          )}
        </button>
      )
    }

    return (
      <button
        type="button"
        aria-pressed={options?.active !== undefined ? active : undefined}
        disabled={disabled}
        onClick={onClick}
        className={[
          'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium hover:bg-hover disabled:opacity-35 cursor-pointer disabled:cursor-default',
          active ? 'bg-raised text-ink' : 'text-ink',
        ].join(' ')}
      >
        <Icon size={16} className={alert || active ? 'text-accent' : 'text-muted'} />
        <span>{label}</span>
        {options?.showWideBadge && badge > 0 && (
          <span
            className={[
              'rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none tabular-nums',
              alert ? 'bg-accent/15 text-accent' : 'bg-base/70 text-muted',
            ].join(' ')}
          >
            {badge}
          </span>
        )}
      </button>
    )
  }

  const canPush =
    repo.remotes.length > 0 && repo.currentRef !== null && Boolean(repo.refs[repo.currentRef])

  return (
    <div className="flex h-[44px] shrink-0 items-center bg-panel px-1.5">
      <button
        type="button"
        title="Toggle references"
        aria-pressed={refsOpen}
        onClick={onToggleRefs}
        className={[
          'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md hover:bg-hover cursor-pointer',
          refsOpen ? 'bg-raised text-ink' : 'text-muted hover:text-ink',
        ].join(' ')}
      >
        <PanelLeft size={17} />
      </button>

      {width > 540 && (
        <div
          title={repo.branch}
          style={{ maxWidth: width * 0.17 }}
          className="truncate px-2.5 text-[13px] font-semibold text-green"
        >
          {repo.branch}
        </div>
      )}

      <div className="mx-1 h-5 w-px shrink-0 bg-edge" />

      <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
        {renderTool('Fetch', CloudDownload, repo.remotes.length > 0 ? onFetch : undefined)}
        {renderTool(
          repo.behind === 0 ? 'Pull' : `Pull ${repo.behind}`,
          ArrowDown,
          repo.upstream && !repo.upstreamGone ? onPull : undefined,
          { badge: repo.behind },
        )}
        {renderTool(
          repo.ahead === 0 ? 'Push' : `Push ${repo.ahead}`,
          ArrowUp,
          canPush ? () => onPush(refRevision(repo, repo.currentRef!)) : undefined,
          { badge: repo.ahead },
        )}

        <div className="mx-1 h-5 w-px shrink-0 bg-edge" />

        {renderTool('Branch', GitBranchPlus, onNewBranch)}
        {renderTool('Tag', Tag, onNewTag)}
        {renderTool('Stash', Archive, repo.tree.count > 0 ? onStash : undefined)}
      </div>

      <div className="flex shrink-0 items-center gap-0.5 pl-1">
        <button
          type="button"
          title="Refresh (F5)"
          onClick={onRefresh}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink cursor-pointer"
        >
          <RefreshCw size={15} />
        </button>

        <div className="mx-0.5 h-5 w-px shrink-0 bg-edge" />

        {single ? (
          <>
            <button
              type="button"
              title="Show graph"
              aria-pressed={!showDetails && !centerOpen}
              onClick={onShowGraph}
              className={[
                'inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-hover cursor-pointer',
                !showDetails && !centerOpen ? 'bg-raised text-ink' : 'text-muted hover:text-ink',
              ].join(' ')}
            >
              <GitGraph size={17} />
            </button>

            {renderTool('Changes', FileDiff, onShowChanges, {
              active: showDetails && changesSelected,
              badge: repo.tree.count,
              alert: repo.tree.hasConflicts,
              showWideBadge: true,
            })}

            {detailsKind !== 'changes' && (
              <button
                type="button"
                title={detailsKind === 'compare' ? 'Show comparison' : 'Show commit details'}
                aria-pressed={showDetails}
                onClick={onToggleDetails}
                className={[
                  'inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-hover cursor-pointer',
                  showDetails ? 'bg-raised text-ink' : 'text-muted hover:text-ink',
                ].join(' ')}
              >
                <PanelRight size={17} />
              </button>
            )}
          </>
        ) : (
          <>
            {renderTool('Changes', FileDiff, onShowChanges, {
              active: showDetails && changesSelected,
              badge: repo.tree.count,
              alert: repo.tree.hasConflicts,
              showWideBadge: true,
            })}

            <button
              type="button"
              title="Toggle details"
              aria-pressed={showDetails}
              onClick={onToggleDetails}
              className={[
                'inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-hover cursor-pointer',
                showDetails ? 'bg-raised text-ink' : 'text-muted hover:text-ink',
              ].join(' ')}
            >
              <PanelRight size={17} />
            </button>
          </>
        )}
      </div>
    </div>
  )
}
