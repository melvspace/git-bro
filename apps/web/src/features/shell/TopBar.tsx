import { Download, FolderOpen } from 'lucide-react'
import { AppMark } from '../../components/ui/AppMark'
import { RepositoryTabs } from './RepositoryTabs'
import { ScaleMenu } from './ScaleMenu'

export function TopBar({
  paths,
  labels,
  active,
  busy,
  isMac,
  onHome,
  onSelect,
  onClose,
  onMove,
  onOpen,
  onClone,
}: {
  paths: readonly string[]
  labels: Readonly<Record<string, string>>
  active: string | null
  busy: boolean
  isMac: boolean
  onHome: () => void
  onSelect: (path: string) => void
  onClose: (path: string) => void
  onMove: (from: number, to: number) => void
  onOpen: () => void
  onClone: () => void
}) {
  return (
    <header className="shrink-0 bg-panel">
      <div className="flex h-[42px] items-center">
        <button
          type="button"
          onClick={onHome}
          className="inline-flex h-full shrink-0 items-center gap-2 px-3 text-[13px] font-bold tracking-tight text-ink hover:bg-hover cursor-pointer"
        >
          <AppMark size={19} />
          <span>GIT3</span>
        </button>

        <div className="h-full w-px shrink-0 bg-edge" />

        <RepositoryTabs
          paths={paths}
          labels={labels}
          active={active}
          onSelect={onSelect}
          onClose={onClose}
          onMove={onMove}
          onNewTab={onHome}
        />

        <div className="h-5 w-px shrink-0 bg-edge" />

        <div className="flex shrink-0 items-center gap-0.5 px-1.5">
          <ScaleMenu isMac={isMac} />

          <button
            type="button"
            title="Open repository"
            onClick={onOpen}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-ink hover:bg-hover min-[650px]:px-2.5 cursor-pointer"
          >
            <FolderOpen size={16} className="text-muted" />
            <span className="hidden min-[650px]:inline">Open</span>
          </button>
          <button
            type="button"
            title="Clone repository"
            onClick={onClone}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-ink hover:bg-hover min-[650px]:px-2.5 cursor-pointer"
          >
            <Download size={16} className="text-muted" />
            <span className="hidden min-[650px]:inline">Clone</span>
          </button>
        </div>
      </div>

      {busy ? (
        <div className="relative h-[2px] w-full overflow-hidden bg-edge">
          <div className="animate-indeterminate absolute inset-y-0 w-1/3 bg-accent" />
        </div>
      ) : (
        <div className="h-px w-full bg-edge" />
      )}
    </header>
  )
}
