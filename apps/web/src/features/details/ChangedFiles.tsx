import type { FileStat } from '@git3/contracts'
import { ListFilter, RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useState, type RefObject } from 'react'
import { shortcutLabel } from '../../api/bridge'
import { CountBadge } from '../../components/ui/CountBadge'
import { ProgressLine } from '../../components/ui/ProgressLine'
import { SearchField } from '../../components/ui/SearchField'
import { FileStatRow } from '../files/FileStatRow'

export interface FileListProps {
  activePath?: string | null
  filterInputRef?: RefObject<HTMLInputElement | null>
  onViewFile: (filePath: string) => void
  onVisibleFiles?: (files: readonly string[]) => void
}

export function ChangedFiles({
  files,
  error,
  emptyMessage,
  activePath,
  filterInputRef,
  onRetry,
  onViewFile,
  onVisibleFiles,
}: FileListProps & {
  files?: readonly FileStat[]
  error: string | null
  emptyMessage: string
  onRetry: () => void
}) {
  const [filterText, setFilterText] = useState('')
  const filter = filterText.trim().toLowerCase()

  const { visible, added, removed } = useMemo(() => {
    const visible = files?.filter(
      (file) => file.path.toLowerCase().includes(filter),
    ) ?? []
    let added = 0
    let removed = 0

    for (const file of visible) {
      added += file.added ?? 0
      removed += file.removed ?? 0
    }

    return { visible, added, removed }
  }, [files, filter])

  useEffect(() => {
    onVisibleFiles?.(visible.map((file) => file.path))
  }, [visible, onVisibleFiles])

  return (
    <>
      <ProgressLine active={!files && !error} label="Loading changed files" />
      {error ? (
        <div className="flex min-h-0 flex-col items-start gap-2 overflow-auto p-3">
          <p role="alert" className="text-accent select-text [overflow-wrap:anywhere]">
            {error}
          </p>
          <button type="button" className="button-plain" onClick={onRetry}>
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      ) : (
        <>
          <div className="flex h-[34px] shrink-0 items-center gap-2 bg-raised/80 px-3">
            <h3 className="font-semibold">Changed files</h3>
            {files && <CountBadge count={visible.length} />}
            {(added > 0 || removed > 0) && (
              <span className="ml-auto flex gap-2 font-mono text-[12px] tabular-nums">
                <span className="text-green">+{added}</span>
                <span className="text-accent">-{removed}</span>
              </span>
            )}
          </div>

          {files?.length !== 0 && (
            <>
              <SearchField
                inputRef={filterInputRef}
                value={filterText}
                onChange={setFilterText}
                placeholder="Filter files by path"
                icon={ListFilter}
                clearLabel="Clear file filter"
                shortcut={shortcutLabel('P')}
              />
              <div className="h-px shrink-0 bg-edge" />
            </>
          )}

          <div className="min-h-[70px] flex-1 overflow-y-auto overflow-x-hidden">
            {files && !visible.length && (
              <p role="status" className="p-3 text-muted">
                {files.length ? 'No matching files' : emptyMessage}
              </p>
            )}
            {visible.map((file) => (
              <FileStatRow
                key={file.path}
                file={file}
                active={activePath === file.path}
                onView={() => onViewFile(file.path)}
              />
            ))}
          </div>
        </>
      )}
    </>
  )
}
