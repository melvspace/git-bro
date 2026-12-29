import { GitBranch } from 'lucide-react'
import { useEffect } from 'react'

export function TrackingBranchModal({
  branches,
  onSelect,
  onClose,
}: {
  branches: readonly string[]
  onSelect: (localRef: string) => void
  onClose: () => void
}) {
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
      <div className="w-full max-w-[380px] rounded-lg border border-border bg-panel p-4 shadow-2xl">
        <h2 className="px-1 pb-3 text-[16px] font-semibold text-ink">
          Choose a tracking branch
        </h2>
        <div className="max-h-[50vh] space-y-0.5 overflow-y-auto">
          {branches.map((branchRef) => (
            <button
              key={branchRef}
              type="button"
              onClick={() => onSelect(branchRef)}
              className="flex h-9 w-full items-center gap-2.5 rounded-md px-3 text-left text-[13px] text-ink hover:bg-hover cursor-pointer"
            >
              <GitBranch size={15} className="shrink-0 text-muted" />
              <span className="truncate">{branchRef.replace(/^refs\/heads\//, '')}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
