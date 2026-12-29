import type { FileStat, RevisionAction } from '@git-bro/contracts'
import { GitCompareArrows, Loader2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import { FileStatRow } from '../files/FileStatRow'

export function ComparisonModal({
  repoRoot,
  action,
  onClose,
  onViewFile,
}: {
  repoRoot: string
  action: RevisionAction
  onClose: () => void
  onViewFile: (filePath: string) => void
}) {
  const [files, setFiles] = useState<FileStat[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setFiles(null)
    setError(null)
    void api
      .compareStats(repoRoot, action.target.id, action.source.id)
      .then((res) => {
        if (!cancelled) setFiles(res)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      cancelled = true
    }
  }, [repoRoot, action.target.id, action.source.id])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex h-[560px] max-h-[85vh] w-full max-w-[720px] flex-col overflow-hidden rounded-lg border border-border bg-panel shadow-2xl">
        <div className="flex shrink-0 items-center gap-3 px-4 py-3">
          <GitCompareArrows size={18} className="shrink-0 text-muted" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold text-ink">
              {action.target.label} → {action.source.label}
            </div>
            <div className="font-mono text-[11px] text-muted">
              {action.target.id.slice(0, 8)} → {action.source.id.slice(0, 8)}
            </div>
          </div>
          <button
            type="button"
            title="Close comparison"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink cursor-pointer"
          >
            <X size={17} />
          </button>
        </div>

        <div className="h-px shrink-0 bg-edge" />

        <div className="min-h-0 flex-1 overflow-y-auto">
          {error ? (
            <div className="flex h-full items-center justify-center p-6 text-[13px] text-accent select-text">
              {error}
            </div>
          ) : files === null ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 size={20} className="animate-spin text-muted" />
            </div>
          ) : files.length === 0 ? (
            <div className="flex h-full items-center justify-center text-[13px] text-muted">
              No file differences
            </div>
          ) : (
            files.map((file) => (
              <FileStatRow
                key={file.path}
                file={file}
                onView={() => onViewFile(file.path)}
              />
            ))
          )}
        </div>
      </div>
    </div>
  )
}
