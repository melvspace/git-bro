import { refRevision, type RepositorySnapshot, type Revision } from '@git3/contracts'
import {
  Archive,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  CloudDownload,
  Ellipsis,
  FileDiff,
  GitBranch,
  GitBranchPlus,
  GitGraph,
  PanelLeft,
  PanelRight,
  RefreshCw,
  Tag,
  type LucideIcon,
} from 'lucide-react'
import { openContextMenu } from '../../state/menu-store'
import { SINGLE_PANE_WIDTH } from './WorkspacePanels'

export const COMPACT_TOOLBAR_WIDTH = 990

interface GitTool {
  label: string
  icon: LucideIcon
  run: () => void
  count?: number
  disabledReason?: string
  dividerBefore?: boolean
}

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
  onNameStash,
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
  onNameStash?: () => void
  onShowGraph: () => void
  onShowChanges: () => void
  onRefresh: () => void
  onToggleDetails: () => void
}) {
  const compact = width < COMPACT_TOOLBAR_WIDTH
  const single = width < SINGLE_PANE_WIDTH
  const showLabels = !compact || (single && width >= 480)
  const { count, hasConflicts } = repo.tree
  const changesLabel = count ? `Changes (${count})` : 'Changes'
  const noRemote = !repo.remotes.length ? 'No remote configured' : undefined
  const stashDisabled = hasConflicts
    ? 'Resolve conflicts first'
    : !repo.head
      ? 'Create a commit first'
      : !count
        ? 'No changes to stash'
        : undefined

  const tools: GitTool[] = [
    {
      label: 'Fetch',
      icon: CloudDownload,
      run: onFetch,
      disabledReason: noRemote,
    },
    {
      label: 'Pull',
      icon: ArrowDown,
      count: repo.behind,
      run: onPull,
      disabledReason: !repo.upstream
        ? 'No upstream branch configured'
        : repo.upstreamGone
          ? 'The upstream branch is gone'
          : undefined,
    },
    {
      label: 'Push',
      icon: ArrowUp,
      count: repo.ahead,
      run: () => {
        if (repo.currentRef) onPush(refRevision(repo, repo.currentRef))
      },
      disabledReason:
        noRemote ??
        (!repo.currentRef || !repo.refs[repo.currentRef]
          ? 'Check out a branch with commits first'
          : undefined),
    },
    {
      label: 'Branch',
      icon: GitBranchPlus,
      run: onNewBranch,
      dividerBefore: true,
    },
    {
      label: 'Tag',
      icon: Tag,
      run: onNewTag,
      disabledReason: !repo.head ? 'Create a commit first' : undefined,
    },
    {
      label: 'Stash',
      icon: Archive,
      run: onStash,
      disabledReason: stashDisabled,
    },
  ]

  const visibleCount = width < 560 ? 0 : single ? 3 : tools.length

  const showMore = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()

    openContextMenu({
      x: rect.left,
      y: rect.bottom + 5,
      actions: [
        ...tools.slice(visibleCount).map((tool, index) => ({
          label: tool.count ? `${tool.label} ${tool.count}` : tool.label,
          icon: tool.icon,
          enabled: !tool.disabledReason,
          help: tool.disabledReason,
          onSelect: tool.run,
          dividerBefore: index > 0 && tool.dividerBefore,
        })),
        ...(onNameStash && !stashDisabled
          ? [
              {
                label: 'Stash with description…',
                icon: Archive,
                onSelect: onNameStash,
              },
            ]
          : []),
      ],
    })
  }

  return (
    <div className="flex h-[44px] shrink-0 items-center gap-1 bg-panel px-2">
      <button
        type="button"
        title="Toggle references"
        aria-pressed={refsOpen}
        onClick={onToggleRefs}
        className="icon-button size-8 aria-pressed:bg-raised aria-pressed:text-ink"
      >
        <PanelLeft size={17} />
      </button>

      <div
        title={repo.branch}
        style={{ maxWidth: width * 0.19 }}
        className="hidden min-w-0 items-center gap-1.5 px-1.5 text-[13px] font-semibold text-green min-[340px]:flex"
      >
        {width >= 680 && <GitBranch size={15} className="shrink-0" />}
        <span className="truncate">{repo.branch}</span>
      </div>

      <div className="mx-1 h-5 w-px shrink-0 bg-edge" />

      <div className="flex shrink-0 items-center gap-0.5">
        {tools.slice(0, visibleCount).map((tool) => {
          const Icon = tool.icon
          const label = tool.count ? `${tool.label} ${tool.count}` : tool.label
          const stash = tool.label === 'Stash'
          const help = stash ? 'Stash all changes including untracked files' : label

          return (
            <div key={tool.label} className="flex items-center">
              {tool.dividerBefore && <div className="mx-1.5 h-5 w-px bg-edge" />}
              <button
                type="button"
                title={tool.disabledReason ? `${label} · ${tool.disabledReason}` : help}
                aria-label={compact ? label : undefined}
                disabled={Boolean(tool.disabledReason)}
                onClick={tool.run}
                className="button-plain px-2 disabled:opacity-70"
              >
                <Icon size={16} className={compact ? 'text-silver' : 'text-muted'} />
                {!compact && tool.label}
                {!!tool.count && (
                  <span aria-hidden={compact} className="font-mono text-[12px] tabular-nums">
                    {tool.count}
                  </span>
                )}
              </button>
              {stash && onNameStash && !tool.disabledReason && (
                <button
                  type="button"
                  title="Stash with description"
                  onClick={onNameStash}
                  className="icon-button h-8 w-6"
                >
                  <ChevronDown size={14} />
                </button>
              )}
            </div>
          )
        })}
        {visibleCount < tools.length && (
          <button
            type="button"
            title="More Git actions"
            aria-haspopup="menu"
            onClick={showMore}
            className="icon-button size-8"
          >
            <Ellipsis size={17} />
          </button>
        )}
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1">
        <button
          type="button"
          title="Refresh (F5)"
          onClick={onRefresh}
          className="icon-button size-8"
        >
          <RefreshCw size={15} />
        </button>
        <div className="mx-0.5 h-5 w-px bg-edge" />

        {single && (
          <button
            type="button"
            title="Show graph"
            aria-pressed={!showDetails && !centerOpen}
            onClick={onShowGraph}
            className="button-plain px-2 text-muted aria-pressed:bg-raised aria-pressed:text-ink"
          >
            <GitGraph size={16} />
            {showLabels && 'Graph'}
          </button>
        )}

        <button
          type="button"
          title={changesLabel}
          aria-label={!showLabels ? changesLabel : undefined}
          aria-pressed={showDetails && changesSelected}
          onClick={onShowChanges}
          className="button-plain gap-1.5 px-2 text-silver aria-pressed:bg-raised aria-pressed:text-ink"
        >
          <FileDiff
            size={16}
            className={
              hasConflicts || (showDetails && changesSelected) ? 'text-accent' : 'text-muted'
            }
          />
          {showLabels && 'Changes'}
          {count > 0 && (
            <span
              aria-hidden={!showLabels}
              className={[
                'rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-tight tabular-nums',
                hasConflicts ? 'bg-accent/15 text-accent' : 'bg-base/70 text-silver',
              ].join(' ')}
            >
              {count}
            </span>
          )}
        </button>

        {(!single || detailsKind !== 'changes') && (
          <button
            type="button"
            title={
              !single
                ? 'Toggle details'
                : detailsKind === 'compare'
                  ? 'Show comparison'
                  : 'Show commit details'
            }
            aria-pressed={showDetails && (!single || !changesSelected)}
            onClick={onToggleDetails}
            className="icon-button size-8 aria-pressed:bg-raised aria-pressed:text-ink"
          >
            <PanelRight size={17} />
          </button>
        )}
      </div>
    </div>
  )
}
