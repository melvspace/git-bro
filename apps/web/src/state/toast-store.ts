import { create } from 'zustand'

export interface ToastMessage {
  readonly id: number
  readonly text: string
}

interface ToastState {
  current: ToastMessage | null
  show: (message: unknown) => void
  clear: () => void
}

let nextId = 1
let dismissTimer: ReturnType<typeof setTimeout> | null = null

export const useToastStore = create<ToastState>((set) => ({
  current: null,
  show: (message) => {
    const text = message instanceof Error ? message.message : String(message)
    const id = nextId++
    if (dismissTimer) clearTimeout(dismissTimer)
    set({ current: { id, text } })
    dismissTimer = setTimeout(() => {
      set((state) => (state.current?.id === id ? { current: null } : state))
    }, 4500)
  },
  clear: () => {
    if (dismissTimer) clearTimeout(dismissTimer)
    set({ current: null })
  },
}))

export function notify(message: unknown) {
  useToastStore.getState().show(message)
}
