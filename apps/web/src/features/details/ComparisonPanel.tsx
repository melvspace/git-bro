import type { FileStat, RevisionAction } from '@git3/contracts'
import { GitCompareArrows, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import { ChangedFiles, type FileListProps } from './ChangedFiles'

export function ComparisonPanel({
  repoRoot,
  action,
  onClose,
  ...fileList
}: FileListProps & {
  repoRoot: string
  action: RevisionAction
  onClose: () => void
}) {
  const [files, setFiles] = useState<FileStat[]>()
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const { target, source } = action

  useEffect(() => {
    let cancelled = false
    setFiles(undefined)
    setError(null)

    void api
      .compareStats(
        repoRoot,
        target.id,
        source.id,
      )
      .then((result) => {
        if (!cancelled) setFiles(result)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })

    return () => {
      cancelled = true
    }
  }, [repoRoot, target.id, source.id, attempt])

  return (
    <section
      aria-label="Comparison"
      className="flex h-full min-w-0 flex-col overflow-y-auto bg-panel"
    >
      <div className="desktop-toolbar flex h-[38px] shrink-0 items-center pl-3">
        <GitCompareArrows size={16} className="shrink-0 text-blue" />
        <h2 className="ml-2 min-w-0 flex-1 font-semibold">Compare changes</h2>
        <button
          type="button"
          title="Close comparison"
          onClick={onClose}
          className="icon-button w-8"
        >
          <X size={16} />
        </button>
      </div>

      <div className="grid shrink-0 grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 px-3 pb-3 select-text">
        {[target, source].map((revision, index) => (
          <div key={index} className="contents">
            <span className="text-[12px] text-muted">{index === 0 ? 'From' : 'To'}</span>
            <span title={revision.label} className="truncate font-medium">
              {revision.label}
            </span>
            <span title={revision.id} className="font-mono text-[12px] text-blue">
              {revision.id.slice(0, 8)}
            </span>
          </div>
        ))}
      </div>

      <ChangedFiles
        {...fileList}
        files={files}
        error={error}
        emptyMessage="No file differences"
        onRetry={() => setAttempt((value) => value + 1)}
      />
    </section>
  )
}
