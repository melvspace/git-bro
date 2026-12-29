import { X } from 'lucide-react'
import { useToastStore } from '../../state/toast-store'

export function ToastHost() {
  const current = useToastStore((s) => s.current)
  const clear = useToastStore((s) => s.clear)

  if (!current) return null

  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2 px-4">
      <div className="pointer-events-auto flex max-w-[560px] items-center gap-3 rounded-lg border border-border bg-raised px-4 py-2.5 text-[13px] text-ink shadow-2xl">
        <span className="break-words select-text">{current.text}</span>
        <button
          type="button"
          title="Dismiss"
          onClick={clear}
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted hover:bg-hover hover:text-ink cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  )
}
