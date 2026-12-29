import type { Commit, CommitDetails } from '@git3/contracts'
import { Copy, GitCommitHorizontal, ListFilter, X } from 'lucide-react'
import { useEffect, useMemo, useState, type RefObject } from 'react'
import { api } from '../../api/client'
import { SearchField } from '../../components/ui/SearchField'
import { notify } from '../../state/toast-store'
import { copyText } from '../../utils/paths'
import { FileStatRow } from '../files/FileStatRow'

export function CommitDetailsPanel({
  repoRoot,
  commit,
  activePath,
  filterInputRef,
  onClose,
  onViewFile,
}: {
  repoRoot: string
  commit: Commit
  activePath?: string | null
  filterInputRef?: RefObject<HTMLInputElement | null>
  onClose: () => void
  onViewFile: (filePath: string) => void
}) {
  const [details, setDetails] = useState<CommitDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filterText, setFilterText] = useState('')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setDetails(null)
    setFilterText('')

    void api
      .commitDetails(repoRoot, commit.id)
      .then((res) => {
        if (!cancelled) {
          setDetails(res)
          setLoading(false)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err))
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [repoRoot, commit.id])

  const filter = filterText.trim().toLowerCase()
  const files = useMemo(() => {
    const all = details?.files ?? []
    if (!filter) return all
    return all.filter((f) => f.path.toLowerCase().includes(filter))
  }, [details, filter])

  return (
    <div className="flex h-full w-full min-w-0 flex-1 min-h-0 flex-col bg-panel">
      <div className="shrink-0 px-3.5 pb-2.5 pt-2">
        <div className="flex items-center gap-2">
          <GitCommitHorizontal size={17} className="shrink-0 text-blue" />
          <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-blue select-text">
            {commit.id.slice(0, 12)}
          </span>
          <button
            type="button"
            title="Copy commit hash"
            onClick={() => {
              void copyText(commit.id).then(() => notify('Copied commit hash'))
            }}
            className="inline-flex h-7 w-7 items-center justify-center rounded text-muted hover:bg-hover hover:text-ink cursor-pointer"
          >
            <Copy size={14} />
          </button>
          <button
            type="button"
            title="Working tree"
            onClick={onClose}
            className="inline-flex h-7 w-7 items-center justify-center rounded text-muted hover:bg-hover hover:text-ink cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {details && (
          <p className="mt-2 whitespace-pre-wrap break-words text-[13px] font-medium leading-[1.4] text-ink select-text">
            {details.message}
          </p>
        )}

        <div className="mt-2.5 text-[12px] text-muted">
          {commit.author} · {commit.date}
        </div>
      </div>

      {loading && (
        <div className="relative h-[2px] w-full overflow-hidden bg-edge">
          <div className="animate-indeterminate absolute inset-y-0 w-1/3 bg-accent" />
        </div>
      )}

      {error && (
        <div className="p-3.5 text-[13px] text-accent select-text">{error}</div>
      )}

      {!loading && !error && details && (
        <>
          <div className="border-t border-edge px-3.5 pb-2 pt-3 text-[11px] font-bold uppercase tracking-[0.8px] text-muted">
            Changed files {files.length}
          </div>

          {details.files.length > 0 && (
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
            {files.length === 0 ? (
              <div className="p-3.5 text-[13px] text-muted">
                {details.files.length === 0 ? 'No file changes' : 'No matching files'}
              </div>
            ) : (
              files.map((file) => (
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
