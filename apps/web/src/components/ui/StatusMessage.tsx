import { CircleAlert, Info, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useToastStore } from '../../state/toast-store'

export function StatusMessage({ children }: { children?: ReactNode }) {
  const current = useToastStore((s) => s.current)
  const clear = useToastStore((s) => s.clear)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    if (!current) {
      setHovered(false)
      setFocused(false)

      return
    }

    if (hovered || focused) return

    const timeout = setTimeout(clear, current.error ? 10000 : 4000)

    return () => clearTimeout(timeout)
  }, [current, clear, hovered, focused])

  if (!current) return children

  return (
    <div
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      className="flex min-h-[25px] shrink-0 items-center gap-2 border-t border-edge bg-panel px-3"
    >
      {current.error ? (
        <CircleAlert size={14} className="shrink-0 text-accent" />
      ) : (
        <Info size={14} className="shrink-0 text-blue" />
      )}
      <span
        role={current.error ? 'alert' : 'status'}
        title={current.text}
        tabIndex={current.error ? 0 : undefined}
        className={
          current.error
            ? 'max-h-[28vh] min-w-0 flex-1 overflow-y-auto py-1.5 text-[12px] whitespace-pre-wrap select-text [overflow-wrap:anywhere]'
            : 'min-w-0 flex-1 truncate text-[12px] text-silver select-text'
        }
      >
        {current.text}
      </span>
      <button type="button" title="Dismiss" onClick={clear} className="icon-button size-6">
        <X size={14} />
      </button>
    </div>
  )
}
