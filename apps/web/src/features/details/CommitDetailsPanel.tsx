import type { Commit, CommitDetails } from '@git3/contracts'
import { Copy, GitCommitHorizontal, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import { copyWithNotice } from '../../utils/paths'
import { ChangedFiles, type FileListProps } from './ChangedFiles'

export function CommitDetailsPanel({
  repoRoot,
  commit,
  onClose,
  ...fileList
}: FileListProps & {
  repoRoot: string
  commit: Commit
  onClose: () => void
}) {
  const [details, setDetails] = useState<CommitDetails | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    setError(null)
    setDetails(null)

    void api
      .commitDetails(repoRoot, commit.id)
      .then((result) => {
        if (!cancelled) setDetails(result)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })

    return () => {
      cancelled = true
    }
  }, [repoRoot, commit.id, attempt])

  const message = details?.message || commit.subject
  const [subject, ...body] = message.split('\n')
  const description = body.join('\n').trim()

  return (
    <section
      aria-label="Commit details"
      className="flex h-full min-w-0 flex-col overflow-y-auto bg-panel"
    >
      <div className="desktop-toolbar flex h-[38px] shrink-0 items-center pl-3">
        <GitCommitHorizontal size={17} className="shrink-0 text-blue" />
        <span
          title={commit.id}
          className="ml-2 min-w-0 flex-1 truncate font-mono text-[12px] text-blue select-text"
        >
          {commit.id.slice(0, 12)}
        </span>
        <button
          type="button"
          title="Copy commit hash"
          onClick={() => copyWithNotice(commit.id, 'Copied commit hash')}
          className="icon-button w-8"
        >
          <Copy size={14} />
        </button>
        <button
          type="button"
          title="Working tree"
          aria-label="Close commit details"
          onClick={onClose}
          className="icon-button w-8"
        >
          <X size={16} />
        </button>
      </div>

      <div
        role="region"
        aria-label="Commit message"
        tabIndex={0}
        className="max-h-[36%] shrink-0 overflow-y-auto px-3 pb-3 select-text [overflow-wrap:anywhere]"
      >
        <h2 className="text-[14px] leading-snug font-semibold">{subject}</h2>
        <div className="mt-1 flex items-center gap-1.5 text-[12px] text-muted">
          <span title={commit.author} className="truncate">
            {commit.author}
          </span>
          <span className="shrink-0">
            · {commit.authoredDate && 'Committed '}
            <time dateTime={commit.date}>{commit.date}</time>
          </span>
        </div>
        {commit.authoredDate && (
          <div className="text-[12px] text-muted">
            Authored <time dateTime={commit.authoredDate}>{commit.authoredDate}</time>
          </div>
        )}
        {description && (
          <p className="mt-2 leading-relaxed whitespace-pre-wrap text-silver">{description}</p>
        )}
      </div>

      <ChangedFiles
        {...fileList}
        files={details?.files}
        error={error}
        emptyMessage="No file changes"
        onRetry={() => setAttempt((value) => value + 1)}
      />
    </section>
  )
}
