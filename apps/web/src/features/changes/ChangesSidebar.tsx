import type { Change, RepositorySnapshot } from '@git-bro/contracts'
import { AlertTriangle, Check, CircleX, Play } from 'lucide-react'
import type { RefObject } from 'react'
import { notify } from '../../state/toast-store'
import { ChangePanes } from './ChangePanes'

export function ChangesSidebar({
  repo,
  message,
  amend,
  filterInputRef,
  onMessageChange,
  onAmendChange,
  onMoveFiles,
  onViewFile,
  onCommit,
  onContinueOperation,
  onAbortOperation,
}: {
  repo: RepositorySnapshot
  message: string
  amend: boolean
  filterInputRef?: RefObject<HTMLInputElement | null>
  onMessageChange: (value: string) => void
  onAmendChange: (value: boolean) => void
  onMoveFiles: (files: readonly Change[]) => void
  onViewFile: (change: Change) => void
  onCommit: (text: string, amend: boolean) => void
  onContinueOperation: () => void
  onAbortOperation: () => void
}) {
  const handleCommitClick = () => {
    const trimmed = message.trim()
    if (!trimmed && !amend) {
      notify('Enter a commit message')
      return
    }
    onCommit(trimmed, amend)
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-panel">
      {repo.operation && (
        <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-edge bg-raised/70 px-2 py-1.5">
          <button
            type="button"
            disabled={repo.tree.hasConflicts}
            onClick={onContinueOperation}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-ink hover:bg-hover disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            <Play size={15} className="text-green" />
            <span>Continue {repo.operation}</span>
          </button>
          <button
            type="button"
            onClick={onAbortOperation}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-ink hover:bg-hover cursor-pointer"
          >
            <CircleX size={15} className="text-accent" />
            <span>Abort</span>
          </button>
        </div>
      )}

      {repo.tree.hasConflicts && (
        <div className="flex shrink-0 items-start gap-2.5 border-b border-edge bg-accent/10 px-3 py-2.5">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-accent" />
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-ink">Unresolved conflicts</div>
            <div className="text-[12px] text-muted">
              Open a conflicted file to choose its resolution.
            </div>
          </div>
        </div>
      )}

      <ChangePanes
        repoRoot={repo.root}
        tree={repo.tree}
        filterInputRef={filterInputRef}
        onView={onViewFile}
        onMove={onMoveFiles}
      />

      <div className="h-px shrink-0 bg-edge" />

      <div className="shrink-0 space-y-2.5 p-3">
        <textarea
          rows={3}
          value={message}
          onChange={(e) => onMessageChange(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault()
              handleCommitClick()
            }
          }}
          placeholder={amend ? 'Leave empty to reuse message' : 'Commit message'}
          className="w-full resize-none rounded-md border border-border bg-base px-3 py-2 text-[13px] text-ink placeholder:text-muted outline-none focus:border-accent select-text"
        />

        <div className="flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-[13px] text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={amend}
              onChange={(e) => onAmendChange(e.target.checked)}
              className="h-4 w-4 rounded border-muted accent-accent cursor-pointer"
            />
            <span>Amend</span>
          </label>

          <button
            type="button"
            onClick={handleCommitClick}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-[13px] font-medium text-base hover:brightness-105 cursor-pointer"
          >
            <Check size={16} />
            <span>Commit</span>
          </button>
        </div>
      </div>
    </div>
  )
}
