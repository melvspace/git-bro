import type { FileStat, RevisionAction } from '@git3/contracts'
import { GitCompareArrows, ListFilter, Loader2, X } from 'lucide-react'
import { useEffect, useMemo, useState, type RefObject } from 'react'
import { api } from '../../api/client'
import { SearchField } from '../../components/ui/SearchField'
import { FileStatRow } from '../files/FileStatRow'

export function ComparisonPanel({
  repoRoot,
  action,
  activePath,
  filterInputRef,
  onClose,
  onViewFile,
}: {
  repoRoot: string
  action: RevisionAction
  activePath?: string | null
  filterInputRef?: RefObject<HTMLInputElement | null>
  onClose: () => void
  onViewFile: (filePath: string) => void
}) {
  const [files, setFiles] = useState<FileStat[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filterText, setFilterText] = useState('')

  useEffect(() => {
    let cancelled = false
    setFiles(null)
    setError(null)
    setFilterText('')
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

  const filter = filterText.trim().toLowerCase()
  const filtered = useMemo(() => {
    if (!files) return []
    if (!filter) return files
    return files.filter((f) => f.path.toLowerCase().includes(filter))
  }, [files, filter])

  return (
    <div className="flex h-full w-full min-w-0 flex-1 min-h-0 flex-col bg-panel">
      <div className="shrink-0 px-3.5 pb-2.5 pt-2">
        <div className="flex items-center gap-2">
          <GitCompareArrows size={16} className="shrink-0 text-blue" />
          <div className="min-w-0 flex-1">
            <div
              title={`${action.target.label} → ${action.source.label}`}
              className="truncate text-[13px] font-semibold text-ink"
            >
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
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted hover:bg-hover hover:text-ink cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {error ? (
        <div className="p-3.5 text-[13px] text-accent select-text">{error}</div>
      ) : files === null ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 size={18} className="animate-spin text-muted" />
        </div>
      ) : (
        <>
          <div className="border-t border-edge px-3.5 pb-2 pt-3 text-[11px] font-bold uppercase tracking-[0.8px] text-muted">
            Changed files {filtered.length}
          </div>

          {files.length > 0 && (
            <>
              <SearchField
                inputRef={filterInputRef}
                value={filterText}
                onChange={setFilterText}
                placeholder="Filter files by path"
                icon={ListFilter}
                clearLabel="Clear file filter"
              />
              <div className="h-px shrink-0 bg-edge" />
            </>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
            {filtered.length === 0 ? (
              <div className="p-3.5 text-[13px] text-muted">
                {files.length === 0 ? 'No file differences' : 'No matching files'}
              </div>
            ) : (
              filtered.map((file) => (
                <FileStatRow
                  key={file.path}
                  file={file}
                  active={activePath === file.path}
                  onView={() => onViewFile(file.path)}
                />
              ))
            )}
          </div>
        </>
      )}
    </div>
  )
}
