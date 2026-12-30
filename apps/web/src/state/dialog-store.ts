import { create } from 'zustand'

interface Confirmation {
  readonly title: string
  readonly description: string
  readonly confirm: string
}

interface DialogState {
  pending: (Confirmation & { resolve: (confirmed: boolean) => void }) | null
  finish: (confirmed: boolean) => void
}

export const useDialogStore = create<DialogState>((set, get) => ({
  pending: null,
  finish: (confirmed) => {
    const { pending } = get()
    set({ pending: null })
    pending?.resolve(confirmed)
  },
}))

export function confirmAction(options: Confirmation) {
  return new Promise<boolean>((resolve) => {
    useDialogStore.getState().pending?.resolve(false)
    useDialogStore.setState({ pending: { ...options, resolve } })
  })
}
