import { Download, FolderOpen } from 'lucide-react'
import { AppMark } from '../../components/ui/AppMark'
import { ProgressLine } from '../../components/ui/ProgressLine'
import { RepositoryTabs } from './RepositoryTabs'
import { ScaleControl } from './ScaleControl'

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
      <div className="desktop-toolbar flex h-[42px] items-center">
        <button
          type="button"
          title="Home"
          aria-current={active === null ? 'page' : undefined}
          onClick={onHome}
          className="inline-flex h-full shrink-0 cursor-pointer items-center gap-2 px-2 font-bold tracking-tight text-ink hover:bg-hover aria-current-page:bg-raised min-[440px]:px-3"
        >
          <AppMark size={19} />
          <span className="hidden min-[440px]:inline">GIT3</span>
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
          isMac={isMac}
        />

        <div className="h-5 w-px shrink-0 bg-edge" />

        <div className="flex h-full shrink-0 items-center">
          <ScaleControl isMac={isMac} />

          <button
            type="button"
            title={`Open repository (${isMac ? 'Cmd' : 'Ctrl'}+O)`}
            aria-label="Open repository"
            disabled={busy}
            onClick={onOpen}
            className="button-plain hidden px-2 min-[380px]:inline-flex min-[650px]:px-2.5"
          >
            <FolderOpen size={16} className="text-muted" />
            <span className="hidden min-[650px]:inline">Open</span>
          </button>
          <button
            type="button"
            title="Clone repository"
            aria-label="Clone repository"
            disabled={busy}
            onClick={onClone}
            className="button-plain hidden px-2 min-[380px]:inline-flex min-[650px]:px-2.5"
          >
            <Download size={16} className="text-muted" />
            <span className="hidden min-[650px]:inline">Clone</span>
          </button>
        </div>
      </div>

      <ProgressLine active={busy} label="Opening repository" />
    </header>
  )
}
