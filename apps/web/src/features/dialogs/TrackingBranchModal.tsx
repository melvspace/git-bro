import { GitBranch } from 'lucide-react'
import { ModalDialog } from '../../components/ui/ModalDialog'

export function TrackingBranchModal({
  branches,
  onSelect,
  onClose,
}: {
  branches: readonly string[]
  onSelect: (localRef: string) => void
  onClose: () => void
}) {
  return (
    <ModalDialog open={true} onClose={onClose} className="w-[calc(100vw-2rem)] max-w-[380px] p-4">
      <h2 className="px-1 pb-3 text-[16px] font-semibold text-ink">Choose a tracking branch</h2>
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
    </ModalDialog>
  )
}
