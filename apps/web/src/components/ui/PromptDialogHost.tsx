import { useEffect, useState } from 'react'
import { useDialogStore } from '../../state/dialog-store'

export function PromptDialogHost() {
  const active = useDialogStore((s) => s.prompt)
  const finish = useDialogStore((s) => s.finishPrompt)
  const [value, setValue] = useState('')

  useEffect(() => {
    setValue(active?.initialValue ?? '')
  }, [active])

  useEffect(() => {
    if (!active) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        finish(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active, finish])

  if (!active) return null

  const canSubmit = active.field === undefined || value.trim().length > 0

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    finish(value.trim())
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) finish(null)
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-[420px] rounded-lg border border-border bg-panel shadow-2xl"
      >
        <div className="px-5 pt-4.5">
          <h2 className="text-[16px] font-semibold text-ink">{active.title}</h2>
        </div>

        <div className="space-y-3 p-5">
          {active.description && (
            <p className="whitespace-pre-wrap break-words text-[13px] text-ink/90 select-text">
              {active.description}
            </p>
          )}
          {active.field !== undefined && (
            <label className="block space-y-1.5">
              <span className="text-[12px] text-muted">{active.field}</span>
              <input
                type="text"
                autoFocus
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full rounded-md border border-border bg-base px-3 py-2 text-[13px] text-ink outline-none focus:border-accent select-text"
              />
            </label>
          )}
        </div>

        <div className="flex justify-end gap-2 px-4 pb-4">
          <button
            type="button"
            onClick={() => finish(null)}
            className="h-9 rounded-md px-3.5 text-[13px] font-medium text-ink hover:bg-hover cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="h-9 rounded-md bg-accent px-4 text-[13px] font-medium text-base hover:brightness-105 disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            {active.confirm ?? 'Continue'}
          </button>
        </div>
      </form>
    </div>
  )
}
