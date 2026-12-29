import { useEffect, useState } from 'react'
import { useDialogStore } from '../../state/dialog-store'
import { ModalDialog } from './ModalDialog'

export function PromptDialogHost() {
  const active = useDialogStore((s) => s.prompt)
  const finish = useDialogStore((s) => s.finishPrompt)
  const [value, setValue] = useState('')

  useEffect(() => {
    setValue(active?.initialValue ?? '')
  }, [active])

  if (!active) return null

  const canSubmit = active.field === undefined || value.trim().length > 0

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    finish(value.trim())
  }

  return (
    <ModalDialog
      open={true}
      onClose={() => finish(null)}
      className="w-[calc(100vw-2rem)] max-w-[420px]"
    >
      <form onSubmit={handleSubmit}>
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
    </ModalDialog>
  )
}
