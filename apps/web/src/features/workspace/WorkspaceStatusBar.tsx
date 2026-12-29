import type { RepositorySnapshot } from '@git-bro/contracts'

export function WorkspaceStatusBar({
  path,
  repo,
}: {
  path: string
  repo: RepositorySnapshot
}) {
  const rightText = repo.upstreamGone
    ? `${repo.upstream} (gone)`
    : repo.upstream === null
      ? repo.branch
      : `${repo.upstream}   ↑ ${repo.ahead}   ↓ ${repo.behind}`

  return (
    <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-edge bg-panel px-3 py-1 text-[11px] text-muted">
      <span title={path} className="min-w-0 flex-1 truncate">
        {path}
      </span>
      <span title={rightText} className="min-w-0 shrink truncate text-right font-mono tabular-nums">
        {rightText}
      </span>
    </footer>
  )
}
