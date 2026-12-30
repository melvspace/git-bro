import { ArrowLeft, CircleAlert, FileCheck2, Loader2, RefreshCw } from 'lucide-react'
import { useRef } from 'react'
import { useViewerShortcuts } from '../../components/ui/useViewerShortcuts'
import type { CenterViewState } from './useCenterViewer'

export function PreviewStatus({
  view,
  backLabel,
  onClose,
  onStage,
}: {
  view: Extract<CenterViewState, { kind: 'loading' | 'error' | 'manual' }>
  backLabel: string
  onClose: () => void
  onStage?: () => void
}) {
  const ref = useRef<HTMLElement>(null)
  useViewerShortcuts(ref, onClose)

  return (
    <section ref={ref} className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-[38px] shrink-0 items-center gap-2 border-b border-edge bg-panel px-2">
        <button type="button" className="button-plain h-7 px-2" onClick={onClose}>
          <ArrowLeft size={14} />
          {backLabel}
        </button>
        <span title={view.path} className="truncate font-mono text-[12px]">
          {view.path}
        </span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5">
        <div className="m-auto flex max-w-[410px] flex-col items-center gap-3 text-center">
          {view.kind === 'loading' ? (
            <Loader2
              role="status"
              aria-label="Loading preview"
              className="animate-spin text-muted"
            />
          ) : view.kind === 'error' ? (
            <>
              <CircleAlert className="text-accent" />
              <p
                role="alert"
                className="whitespace-pre-wrap select-text [overflow-wrap:anywhere]"
              >
                {view.message}
              </p>
              <button type="button" className="button-plain" onClick={view.retry}>
                <RefreshCw size={14} />
                Retry
              </button>
            </>
          ) : (
            <>
              <FileCheck2 className="text-blue" />
              <h2 className="font-semibold">Review the resolution in your editor</h2>
              <p className="text-muted">
                No editable conflict markers were found. Check the file or deletion before
                staging.
              </p>
              <button type="button" className="button-primary" onClick={onStage}>
                Stage resolution
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
