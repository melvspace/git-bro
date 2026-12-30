import type { Change, RepositorySnapshot } from '@git3/contracts'
import { AlertTriangle, Check, CircleX, Play } from 'lucide-react'
import { useState, type RefObject } from 'react'
import { shortcutLabel } from '../../api/bridge'
import { notify } from '../../state/toast-store'
import { ChangePanes } from './ChangePanes'

export function ChangesSidebar({
  repo,
  message,
  amend,
  activeChange,
  filterInputRef,
  onMessageChange,
  onAmendChange,
  onMoveFiles,
  onVisibleFiles,
  onViewFile,
  onCommit,
  onContinueOperation,
  onAbortOperation,
}: {
  repo: RepositorySnapshot
  message: string
  amend: boolean
  activeChange?: { readonly path: string; readonly staged: boolean } | null
  filterInputRef?: RefObject<HTMLInputElement | null>
  onMessageChange: (value: string) => void
  onAmendChange: (value: boolean) => void
  onMoveFiles: (files: readonly Change[]) => void
  onVisibleFiles?: (files: readonly Change[]) => void
  onViewFile: (change: Change) => void
  onCommit: (text: string, amend: boolean) => void
  onContinueOperation: () => void
  onAbortOperation: () => void
}) {
  const [confirmAbort, setConfirmAbort] = useState(false)
  const trimmed = message.trim()
  const { hasConflicts, staged, unstaged } = repo.tree
  const conflicts = unstaged.filter((file) => file.status === 'U').length
  const canAmend = Boolean(repo.head) && !repo.operation
  const amending = canAmend && amend
  const commitLabel = amending ? 'Amend commit' : 'Commit'
  const shortcut = shortcutLabel('Enter')
  const commitDisabledReason =
    !amending && !staged.length
      ? 'Stage changes before committing'
      : !amending && !trimmed
        ? 'Enter a commit message'
        : undefined

  const handleCommitClick = () => {
    if (commitDisabledReason) {
      notify(commitDisabledReason)

      return
    }

    onCommit(trimmed, amending)
  }

  return (
    <section
      aria-label="Working tree"
      className="flex h-full min-w-0 flex-col overflow-y-auto bg-panel"
    >
      {repo.operation && confirmAbort ? (
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-accent/20 bg-accent/10 px-3 py-2"
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return

            event.preventDefault()
            event.stopPropagation()
            setConfirmAbort(false)
          }}
        >
          <span className="text-[12px]">
            Abort {repo.operation} and discard conflict resolutions?
          </span>
          <div className="ml-auto flex gap-1">
            <button
              type="button"
              autoFocus
              onClick={() => setConfirmAbort(false)}
              className="button-plain"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmAbort(false)
                onAbortOperation()
              }}
              className="button-primary"
            >
              Abort {repo.operation}
            </button>
          </div>
        </div>
      ) : (
        repo.operation && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-edge bg-raised/70 px-2 py-1">
            <button
              type="button"
              disabled={hasConflicts}
              title={hasConflicts ? 'Resolve all conflicts to continue' : undefined}
              onClick={onContinueOperation}
              className="button-plain px-2"
            >
              <Play size={15} className={hasConflicts ? 'text-muted' : 'text-green'} />
              Continue {repo.operation}
            </button>
            <button
              type="button"
              onClick={() => setConfirmAbort(true)}
              className="button-plain px-2 text-danger"
            >
              <CircleX size={15} />
              Abort
            </button>
          </div>
        )
      )}

      {hasConflicts && (
        <div className="flex shrink-0 items-center gap-2.5 border-b border-accent/20 bg-accent/10 px-3 py-2.5">
          <AlertTriangle size={16} className="shrink-0 text-accent" />
          <div>
            <div className="font-medium">
              {conflicts} unresolved {conflicts === 1 ? 'conflict' : 'conflicts'}
            </div>
            <div className="text-[12px] text-silver">
              Open each conflicted file to resolve it.
            </div>
          </div>
        </div>
      )}

      <ChangePanes
        repoRoot={repo.root}
        tree={repo.tree}
        activeChange={activeChange}
        filterInputRef={filterInputRef}
        onView={onViewFile}
        onMove={onMoveFiles}
        onVisibleFiles={onVisibleFiles}
      />

      {!hasConflicts && (
        <div className="commit-form flex shrink-0 flex-col gap-2.5 border-t border-edge p-3">
          {amending && (
            <div role="status" className="flex items-center gap-1.5 text-[12px] text-accent">
              <AlertTriangle size={14} />
              Replaces commit
              <span className="font-mono">{repo.head?.slice(0, 8)}</span>
            </div>
          )}
          <textarea
            rows={3}
            aria-label="Commit message"
            value={message}
            onChange={(e) => onMessageChange(e.target.value)}
            onKeyDown={(e) => {
              if (
                (e.ctrlKey || e.metaKey) &&
                e.key === 'Enter' &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault()
                handleCommitClick()
              }
            }}
            placeholder={amending ? 'Leave empty to reuse message' : 'Commit message'}
            className="w-full resize-none rounded-md border border-border bg-base px-3 py-2 text-[13px] text-ink outline-none select-text placeholder:text-muted focus:border-blue"
          />

          <div className="flex items-center justify-between gap-2">
            <label
              title={canAmend ? 'Replace the last commit' : 'No commit available to amend'}
              className="inline-flex cursor-pointer items-center gap-2 has-disabled:cursor-default has-disabled:text-muted"
            >
              <input
                type="checkbox"
                checked={amending}
                disabled={!canAmend}
                onChange={(e) => onAmendChange(e.target.checked)}
                className="size-4 cursor-pointer accent-accent disabled:cursor-default"
              />
              Amend
            </label>

            <button
              type="button"
              disabled={Boolean(commitDisabledReason)}
              title={commitDisabledReason ?? `${commitLabel} (${shortcut})`}
              onClick={handleCommitClick}
              className="button-primary"
            >
              <Check size={16} />
              {commitLabel}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
