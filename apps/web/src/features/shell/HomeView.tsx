import { Download, FolderGit2, FolderOpen, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { AppMark } from '../../components/ui/AppMark'
import { basename } from '../../utils/paths'

export function HomeView({
  recent,
  isMac = false,
  busy = false,
  repositoryForm,
  onOpen,
  onClone,
  onOpenRecent,
  onRemoveRecent,
}: {
  recent: readonly string[]
  isMac?: boolean
  busy?: boolean
  repositoryForm?: ReactNode
  onOpen: () => void
  onClone: () => void
  onOpenRecent: (path: string) => void
  onRemoveRecent: (path: string) => void
}) {
  const hasRecent = recent.length > 0

  return (
    <div className="flex h-full flex-col overflow-y-auto px-6 py-8">
      <div
        className={[
          'mx-auto my-auto grid w-full items-start gap-8',
          hasRecent
            ? 'max-w-[510px] min-[800px]:max-w-[800px] min-[800px]:grid-cols-[252px_1fr] min-[800px]:gap-14'
            : 'max-w-[300px]',
        ].join(' ')}
      >
        <div>
          <div className="mb-6 flex items-center gap-3">
            <AppMark size={40} />
            <h1 className="text-[32px] leading-none font-bold tracking-tight">GIT3</h1>
          </div>

          {repositoryForm ?? (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={onOpen}
                className="button-primary h-10 justify-start gap-2.5 px-4 font-semibold"
              >
                <FolderOpen size={17} />
                Open repository
                <kbd className="ml-auto text-[11px] font-medium opacity-80">
                  {isMac ? '⌘ O' : 'Ctrl+O'}
                </kbd>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onClone}
                className="button-plain h-10 justify-start gap-2.5 border border-border bg-panel px-4"
              >
                <Download size={17} className="text-muted" />
                Clone repository
              </button>
            </div>
          )}

          <p className="mt-4 text-[13px] leading-relaxed text-muted">
            You can also drop a repository folder anywhere in this window.
          </p>
        </div>

        {hasRecent && (
          <section aria-labelledby="recents-title" className="min-w-0">
            <h2
              id="recents-title"
              className="mb-2 flex items-center gap-2 border-b border-edge px-2 pb-3 text-[14px] font-semibold"
            >
              Recent repositories
              <span className="font-mono text-[12px] font-normal text-muted">
                {recent.length}
              </span>
            </h2>
            <div className="space-y-0.5 min-[800px]:max-h-[min(48vh,390px)] min-[800px]:overflow-y-auto">
              {recent.map((repoPath) => (
                <div
                  key={repoPath}
                  className="group flex items-center gap-1 rounded-md pr-2 hover:bg-raised focus-within:bg-raised"
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onOpenRecent(repoPath)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-left"
                  >
                    <FolderGit2
                      size={17}
                      className="shrink-0 text-muted group-hover:text-accent"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">
                        {basename(repoPath)}
                      </span>
                      <span title={repoPath} className="block truncate text-[12px] text-muted">
                        {repoPath}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    title="Remove from recents"
                    aria-label={`Remove ${basename(repoPath)} from recents`}
                    onClick={() => onRemoveRecent(repoPath)}
                    className="icon-button opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
