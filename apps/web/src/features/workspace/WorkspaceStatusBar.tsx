import type { RepositorySnapshot } from '@git3/contracts'
import { ArrowDown, ArrowUp, Cloud, CloudOff, FolderGit2, GitBranch } from 'lucide-react'
import { copyWithNotice } from '../../utils/paths'

export function WorkspaceStatusBar({
  path,
  repo,
}: {
  path: string
  repo: RepositorySnapshot
}) {
  const { upstream, upstreamGone, ahead, behind } = repo
  const label = upstreamGone ? `${upstream} (gone)` : (upstream ?? repo.branch)
  const BranchIcon = upstreamGone ? CloudOff : upstream ? Cloud : GitBranch

  return (
    <footer className="flex h-[25px] shrink-0 items-center justify-between gap-3 border-t border-edge bg-panel px-2 text-[11px] text-muted">
      <button
        type="button"
        title={`Copy repository path\n${path}`}
        onClick={() => void copyWithNotice(path, 'Copied repository path')}
        className="flex h-full min-w-0 cursor-pointer items-center gap-1.5 rounded px-1 hover:bg-raised hover:text-ink"
      >
        <FolderGit2 size={13} className="shrink-0" />
        <span className="truncate text-left [direction:rtl]">
          <bdi>{path}</bdi>
        </span>
      </button>

      <div
        title={
          upstream && !upstreamGone ? `${label} · ${ahead} ahead, ${behind} behind` : label
        }
        className="flex min-w-0 max-w-[55%] items-center gap-1.5 px-1 font-mono tabular-nums"
      >
        <BranchIcon size={13} className={upstreamGone ? 'shrink-0 text-accent' : 'shrink-0'} />
        <span className="truncate">{label}</span>
        {upstream && !upstreamGone && (
          <span className="flex shrink-0 items-center">
            <ArrowUp size={12} />
            {ahead}
            <span className="sr-only"> ahead, </span>
            <ArrowDown size={12} className="ml-1" />
            {behind}
            <span className="sr-only"> behind</span>
          </span>
        )}
      </div>
    </footer>
  )
}
