import { Download, Folder, FolderOpen, X } from 'lucide-react'
import { AppMark } from '../../components/ui/AppMark'
import { basename } from '../../utils/paths'

export function HomeView({
  recent,
  onOpen,
  onClone,
  onOpenRecent,
  onRemoveRecent,
}: {
  recent: readonly string[]
  onOpen: () => void
  onClone: () => void
  onOpenRecent: (path: string) => void
  onRemoveRecent: (path: string) => void
}) {
  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-base p-6">
      <div className="w-full max-w-[540px]">
        <div className="flex items-center gap-3.5">
          <AppMark size={42} />
          <h1 className="text-[34px] font-bold tracking-[-1px] text-ink">GIT3</h1>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onOpen}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-[13px] font-medium text-base hover:brightness-105 cursor-pointer"
          >
            <FolderOpen size={16} />
            <span>Open repository</span>
          </button>
          <button
            type="button"
            onClick={onClone}
            className="inline-flex h-10 items-center gap-2 rounded-md border border-border px-4 text-[13px] font-medium text-ink hover:bg-hover cursor-pointer"
          >
            <Download size={16} />
            <span>Clone repository</span>
          </button>
        </div>

        <p className="mt-3.5 text-[13px] text-muted">
          Or drop a repository folder anywhere in this window.
        </p>

        <div className="my-6 h-px bg-edge" />

        <div className="px-2 pb-2 text-[11px] font-bold uppercase tracking-[0.8px] text-muted">
          Recent repositories
        </div>

        {recent.length === 0 ? (
          <p className="px-3 py-3 text-[13px] text-muted">
            Repositories you open will appear here.
          </p>
        ) : (
          <div className="space-y-0.5">
            {recent.map((repoPath) => (
              <div
                key={repoPath}
                className="group flex items-center gap-1 rounded-md pr-1.5 hover:bg-raised"
              >
                <button
                  type="button"
                  onClick={() => onOpenRecent(repoPath)}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-md px-3 py-2 text-left outline-none focus-visible:ring-1 focus-visible:ring-accent cursor-pointer"
                >
                  <Folder size={17} className="shrink-0 text-muted" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-ink">
                      {basename(repoPath)}
                    </span>
                    <span className="block truncate text-[12px] text-muted">{repoPath}</span>
                  </span>
                </button>
                <button
                  type="button"
                  title="Remove from recents"
                  onClick={() => onRemoveRecent(repoPath)}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted opacity-70 outline-none hover:bg-hover hover:text-ink hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-1 focus-visible:ring-accent cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
