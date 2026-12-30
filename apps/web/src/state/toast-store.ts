import { create } from 'zustand'

export interface ToastMessage {
  readonly text: string
  readonly error: boolean
}

interface ToastState {
  current: ToastMessage | null
  show: (message: unknown) => void
  clear: () => void
}

export const useToastStore = create<ToastState>((set) => ({
  current: null,
  show: (message) => {
    const error = message instanceof Error
    const text = error ? message.message : String(message)

    set({ current: { text, error } })
  },
  clear: () => set({ current: null }),
}))

export function notify(message: unknown) {
  useToastStore.getState().show(message)
}
