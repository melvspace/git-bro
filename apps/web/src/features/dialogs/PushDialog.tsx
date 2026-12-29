import type { RepositorySnapshot, Revision } from '@git-bro/contracts'
import { ArrowUp, GitBranch } from 'lucide-react'
import { useEffect, useState } from 'react'

export interface PushPlan {
  readonly source: Revision
  readonly remote: string
  readonly branch: string
  readonly track: boolean
}

export function PushDialog({
  repo,
  source,
  initialRemote,
  onClose,
  onConfirm,
}: {
  repo: RepositorySnapshot
  source: Revision
  initialRemote?: string
  onClose: () => void
  onConfirm: (plan: PushPlan) => void
}) {
  const upstream = source.ref ? repo.tracking[source.ref] : undefined
  const defaultRemote =
    initialRemote ??
    (upstream && repo.remotes.includes(upstream.remote)
      ? upstream.remote
      : repo.remotes.includes('origin')
        ? 'origin'
        : repo.remotes[0] ?? 'origin')

  const [remote, setRemote] = useState(defaultRemote)
  const [branch, setBranch] = useState(
    defaultRemote === upstream?.remote ? upstream.branch : source.label,
  )
  const [track, setTrack] = useState(!upstream)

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

  const target = branch.trim()
  const known = Boolean(repo.refs[`refs/remotes/${remote}/${target}`])
  const unchanged = upstream?.remote === remote && upstream?.branch === target

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!target) return
    onConfirm({
      source,
      remote,
      branch: target,
      track: track && !unchanged,
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-[440px] rounded-lg border border-border bg-panel shadow-2xl"
      >
        <div className="px-5 pt-4.5">
          <h2 className="text-[16px] font-semibold text-ink">Push branch</h2>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-center gap-2">
            <GitBranch size={15} className="shrink-0 text-green" />
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">
              {source.label}
            </span>
            <span className="shrink-0 font-mono text-[12px] text-muted">
              {source.id.slice(0, 8)}
            </span>
          </div>

          <label className="block space-y-1.5">
            <span className="text-[12px] text-muted">Remote</span>
            <select
              value={remote}
              onChange={(e) => setRemote(e.target.value)}
              className="w-full rounded-md border border-border bg-base px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
            >
              {repo.remotes.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-[12px] text-muted">Destination branch</span>
            <input
              type="text"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              className="w-full rounded-md border border-border bg-base px-3 py-2 text-[13px] text-ink outline-none focus:border-accent select-text"
            />
          </label>

          {!unchanged && (
            <label className="inline-flex items-center gap-2 text-[13px] text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={track}
                onChange={(e) => setTrack(e.target.checked)}
                className="h-4 w-4 rounded border-muted accent-accent cursor-pointer"
              />
              <span>Set this branch as upstream</span>
            </label>
          )}

          <p className="text-[12px] text-muted">
            {known
              ? `Update ${remote}/${target} without force pushing.`
              : `Push to ${remote}/${target}. Git will create the branch if needed.`}
          </p>
        </div>

        <div className="flex justify-end gap-2 px-4 pb-4">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-md px-3.5 text-[13px] font-medium text-ink hover:bg-hover cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!target}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-[13px] font-medium text-base hover:brightness-105 disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            <ArrowUp size={15} />
            <span>Push</span>
          </button>
        </div>
      </form>
    </div>
  )
}
