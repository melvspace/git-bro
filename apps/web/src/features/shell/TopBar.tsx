import { Download, FolderOpen, Plus } from 'lucide-react'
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
        />

        <div className="flex shrink-0 items-center gap-0.5 px-1.5">
          <button
            type="button"
            title="New tab"
            onClick={onHome}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink cursor-pointer"
          >
            <Plus size={17} />
          </button>

          <ScaleMenu isMac={isMac} />

          <div className="hidden items-center gap-0.5 min-[650px]:flex">
            <button
              type="button"
              onClick={onOpen}
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-ink hover:bg-hover cursor-pointer"
            >
              <FolderOpen size={16} className="text-muted" />
              <span>Open</span>
            </button>
            <button
              type="button"
              onClick={onClone}
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-ink hover:bg-hover cursor-pointer"
            >
              <Download size={16} className="text-muted" />
              <span>Clone</span>
            </button>
          </div>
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
