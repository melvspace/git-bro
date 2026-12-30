import { X, type LucideIcon } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

type ActionProps = {
  title: string
  icon: LucideIcon
  confirm: string
  onCancel: () => void
  disabled?: boolean
  busy?: boolean
  stacked?: boolean
}

export function InlineAction({
  title,
  icon: Icon,
  confirm,
  disabled,
  busy,
  stacked,
  onCancel,
  onSubmit,
  children,
}: ActionProps & {
  onSubmit: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLFormElement>(null)

  useLayoutEffect(() => {
    const input = ref.current?.querySelector('input')

    if (input) {
      input.focus()
      input.select()
    } else {
      ref.current?.querySelector('button')?.focus()
    }
  }, [])

  return (
    <form
      ref={ref}
      aria-label={title}
      onSubmit={(event) => {
        event.preventDefault()

        if (!disabled && !busy) onSubmit()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.nativeEvent.isComposing || busy) return

        event.preventDefault()
        event.stopPropagation()
        onCancel()
      }}
      className={[
        'flex w-full min-w-0 flex-wrap items-center gap-2',
        stacked ? 'flex-col items-stretch' : '',
      ].join(' ')}
    >
      <div
        title={title}
        className={[
          'flex min-w-0 items-center gap-2 text-[13px] font-semibold',
          stacked ? '' : 'min-[480px]:max-w-[29%] min-[770px]:max-w-[42%]',
        ].join(' ')}
      >
        <Icon size={16} className="shrink-0 text-accent" />
        <span className="truncate">{title}</span>
      </div>
      {children}
      <div className="ml-auto flex shrink-0 items-center justify-end gap-1">
        <button type="submit" disabled={disabled || busy} className="button-primary">
          {confirm}
        </button>
        <button
          type="button"
          title="Cancel (Esc)"
          aria-label="Cancel"
          disabled={busy}
          onClick={onCancel}
          className="icon-button size-8"
        >
          <X size={16} />
        </button>
      </div>
    </form>
  )
}

export function TextAction({
  field,
  initial = '',
  optional = false,
  validate,
  onConfirm,
  ...action
}: ActionProps & {
  field: string
  initial?: string
  optional?: boolean
  validate?: (value: string) => string | undefined
  onConfirm: (value: string) => void
}) {
  const [value, setValue] = useState(initial)
  const id = useId()
  const trimmed = value.trim()
  const error = trimmed && validate?.(trimmed)

  return (
    <InlineAction
      {...action}
      disabled={Boolean(error) || (!optional && !trimmed)}
      onSubmit={() => onConfirm(trimmed)}
    >
      <input
        aria-label={field}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? id : undefined}
        type="text"
        spellCheck={false}
        autoComplete="off"
        placeholder={field}
        value={value}
        disabled={action.busy}
        onChange={(event) => setValue(event.target.value)}
        className={
          action.stacked ? 'action-input w-full' : 'action-input min-w-[130px] flex-1'
        }
      />
      {error && (
        <span id={id} role="status" className="order-last w-full text-[12px] text-accent">
          {error}
        </span>
      )}
    </InlineAction>
  )
}
