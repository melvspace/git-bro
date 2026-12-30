import type { RepositorySnapshot, Revision } from '@git3/contracts'
import { ArrowRight, ArrowUp } from 'lucide-react'
import { useId, useState } from 'react'
import { InlineAction } from '../../components/ui/InlineAction'
import { refNameError } from './ref-name'

export interface PushPlan {
  readonly source: Revision
  readonly remote: string
  readonly branch: string
  readonly track: boolean
}

export function PushForm({
  repo,
  source,
  initialRemote,
  onCancel,
  onConfirm,
}: {
  repo: RepositorySnapshot
  source: Revision
  initialRemote?: string
  onCancel: () => void
  onConfirm: (plan: PushPlan) => void
}) {
  const upstream = source.ref ? repo.tracking[source.ref] : undefined
  const defaultRemote =
    initialRemote ??
    (upstream && repo.remotes.includes(upstream.remote)
      ? upstream.remote
      : repo.remotes.includes('origin')
        ? 'origin'
        : (repo.remotes[0] ?? 'origin'))

  const [remote, setRemote] = useState(defaultRemote)
  const [branch, setBranch] = useState(
    defaultRemote === upstream?.remote ? upstream.branch : source.label,
  )
  const [track, setTrack] = useState(!upstream)
  const id = useId()
  const target = branch.trim()
  const known = Boolean(repo.refs[`refs/remotes/${remote}/${target}`])
  const unchanged = upstream?.remote === remote && upstream?.branch === target
  const changedSource = !source.ref || repo.refs[source.ref] !== source.id
  const error = changedSource
    ? 'The source branch changed. Reopen Push to review the new commit.'
    : !repo.remotes.includes(remote)
      ? 'Choose an available remote.'
      : target && refNameError(target)

  return (
    <InlineAction
      title={`Push ${source.label}`}
      icon={ArrowUp}
      confirm="Push"
      disabled={!target || Boolean(error)}
      onCancel={onCancel}
      onSubmit={() =>
        onConfirm({ source, remote, branch: target, track: track && !unchanged })
      }
    >
      <ArrowRight size={14} className="shrink-0 text-muted" />
      <div className="flex min-w-[210px] flex-1 items-center gap-1">
        <select
          aria-label="Remote"
          value={remote}
          onChange={(e) => setRemote(e.target.value)}
          className="action-input max-w-[42%] cursor-pointer"
        >
          {repo.remotes.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <span className="text-muted">/</span>
        <input
          type="text"
          aria-label="Destination branch"
          aria-invalid={Boolean(error)}
          aria-describedby={id}
          spellCheck={false}
          placeholder="Destination branch"
          value={branch}
          onChange={(e) => setBranch(e.target.value)}
          className="action-input min-w-0 flex-1"
        />
      </div>
      {!unchanged && (
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={track}
            onChange={(e) => setTrack(e.target.checked)}
            className="size-4 cursor-pointer accent-accent"
          />
          Set upstream
        </label>
      )}
      <span
        id={id}
        role="status"
        className={error ? 'order-last w-full text-[12px] text-accent' : 'sr-only'}
      >
        {error ||
          (known
            ? 'Update existing branch without force pushing.'
            : 'Create branch if needed.')}
      </span>
    </InlineAction>
  )
}
