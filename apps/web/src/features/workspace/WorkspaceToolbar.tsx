import { refRevision, type RepositorySnapshot, type Revision } from '@git-bro/contracts'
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
  showDetails,
  onToggleRefs,
  onFetch,
  onPull,
  onPush,
  onNewBranch,
  onNewTag,
  onStash,
  onShowChanges,
  onRefresh,
  onToggleDetails,
}: {
  repo: RepositorySnapshot
  width: number
  showDetails: boolean
  onToggleRefs: () => void
  onFetch: () => void
  onPull: () => void
  onPush: (source: Revision) => void
  onNewBranch: () => void
  onNewTag: () => void
  onStash: () => void
  onShowChanges: () => void
  onRefresh: () => void
  onToggleDetails: () => void
}) {
  const compact = width < COMPACT_TOOLBAR_WIDTH
  const single = width < SINGLE_PANE_WIDTH

  const renderTool = (label: string, Icon: LucideIcon, onClick?: () => void) => {
    const disabled = !onClick
    if (compact) {
      return (
        <button
          type="button"
          title={label}
          disabled={disabled}
          onClick={onClick}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink disabled:opacity-35 cursor-pointer disabled:cursor-default"
        >
          <Icon size={17} />
        </button>
      )
    }

    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-ink hover:bg-hover disabled:opacity-35 cursor-pointer disabled:cursor-default"
      >
        <Icon size={16} className="text-muted" />
        <span>{label}</span>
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
        onClick={onToggleRefs}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink cursor-pointer"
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
        )}
        {renderTool(
          repo.ahead === 0 ? 'Push' : `Push ${repo.ahead}`,
          ArrowUp,
          canPush ? () => onPush(refRevision(repo, repo.currentRef!)) : undefined,
        )}

        <div className="mx-1 h-5 w-px shrink-0 bg-edge" />

        {renderTool('Branch', GitBranchPlus, onNewBranch)}
        {renderTool('Tag', Tag, onNewTag)}
        {renderTool('Stash', Archive, repo.tree.count > 0 ? onStash : undefined)}
      </div>

      <div className="flex shrink-0 items-center gap-0.5 pl-1">
        {renderTool('Changes', FileDiff, onShowChanges)}

        <button
          type="button"
          title="Refresh (F5)"
          onClick={onRefresh}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink cursor-pointer"
        >
          <RefreshCw size={15} />
        </button>

        <button
          type="button"
          title={single ? (showDetails ? 'Show graph' : 'Show details') : 'Toggle details'}
          onClick={onToggleDetails}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink cursor-pointer"
        >
          {single && showDetails ? <GitGraph size={17} /> : <PanelRight size={17} />}
        </button>
      </div>
    </div>
  )
}
