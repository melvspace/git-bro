import { Dialog } from '@base-ui/react/dialog'
import type { ReactNode } from 'react'
import { cn } from '../../utils/cn'

export const DialogTitle = Dialog.Title
export const DialogDescription = Dialog.Description

export function ModalDialog({
  open,
  onClose,
  dismissible = true,
  className,
  children,
}: {
  open: boolean
  onClose: () => void
  dismissible?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && dismissible) onClose()
      }}
      disablePointerDismissal={!dismissible}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px]" />
        <Dialog.Popup
          className={cn(
            'fixed left-1/2 top-1/2 z-50 max-h-[calc(100vh-24px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-border bg-panel shadow-2xl outline-none [overflow-wrap:anywhere]',
            className,
          )}
        >
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
