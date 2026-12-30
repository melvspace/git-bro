import { Search, X, type LucideIcon } from 'lucide-react'
import { useRef, type ReactNode, type RefObject } from 'react'

export function SearchField({
  value,
  onChange,
  placeholder,
  inputRef,
  icon: Icon = Search,
  clearLabel = 'Clear search',
  shortcut,
  trailing,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  inputRef?: RefObject<HTMLInputElement | null>
  icon?: LucideIcon
  clearLabel?: string
  shortcut?: string
  trailing?: ReactNode
}) {
  const fallbackRef = useRef<HTMLInputElement>(null)
  const ref = inputRef ?? fallbackRef

  const clear = () => {
    onChange('')
    ref.current?.focus()
  }

  return (
    <div className="group/search flex h-[38px] shrink-0 items-center gap-2 bg-panel px-3 has-[input:focus]:bg-raised has-[input:focus]:inset-ring has-[input:focus]:inset-ring-blue">
      <Icon
        size={15}
        className="shrink-0 text-muted group-has-[input:focus]/search:text-blue"
      />
      <input
        ref={ref}
        type="text"
        spellCheck={false}
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || !value || e.nativeEvent.isComposing) return

          e.preventDefault()
          e.stopPropagation()
          clear()
        }}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none select-text placeholder:text-muted"
      />
      {value ? (
        <button
          type="button"
          title={clearLabel}
          onClick={clear}
          className="icon-button size-6"
        >
          <X size={14} />
        </button>
      ) : shortcut ? (
        <kbd
          aria-hidden="true"
          className="shortcut group-has-[input:focus]/search:hidden"
        >
          {shortcut}
        </kbd>
      ) : null}
      {trailing}
    </div>
  )
}
