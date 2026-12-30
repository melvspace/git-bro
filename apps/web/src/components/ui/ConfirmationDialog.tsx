import { useDialogStore } from '../../state/dialog-store'
import { DialogDescription, DialogTitle, ModalDialog } from './ModalDialog'

export function ConfirmationDialog() {
  const pending = useDialogStore((s) => s.pending)
  const finish = useDialogStore((s) => s.finish)

  if (!pending) return null

  return (
    <ModalDialog
      open
      onClose={() => finish(false)}
      className="w-[calc(100vw-2rem)] max-w-[440px] p-5"
    >
      <DialogTitle className="text-[16px] font-semibold">{pending.title}</DialogTitle>
      <DialogDescription className="mt-3 whitespace-pre-wrap text-silver select-text">
        {pending.description}
      </DialogDescription>
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          className="button-plain"
          onClick={() => finish(false)}
        >
          Cancel
        </button>
        <button
          type="button"
          className="button-primary"
          onClick={() => finish(true)}
        >
          {pending.confirm}
        </button>
      </div>
    </ModalDialog>
  )
}
