import { Search, X, type LucideIcon } from 'lucide-react'
import type { ReactNode, RefObject } from 'react'

export function SearchField({
  value,
  onChange,
  placeholder,
  inputRef,
  icon: Icon = Search,
  clearLabel = 'Clear search',
  trailing,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  inputRef?: RefObject<HTMLInputElement | null>
  icon?: LucideIcon
  clearLabel?: string
  trailing?: ReactNode
}) {
  return (
    <div className="flex h-9 shrink-0 items-center gap-2 px-3 bg-panel">
      <Icon size={15} className="shrink-0 text-muted" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-[13px] text-ink placeholder:text-muted outline-none select-text"
      />
      {value.length > 0 && (
        <button
          type="button"
          title={clearLabel}
          onClick={() => onChange('')}
          className="inline-flex h-6 w-6 items-center justify-center rounded text-muted hover:bg-hover hover:text-ink cursor-pointer"
        >
          <X size={13} />
        </button>
      )}
      {trailing}
    </div>
  )
}
