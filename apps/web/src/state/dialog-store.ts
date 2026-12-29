import { create } from 'zustand'

export interface PromptOptions {
  readonly title: string
  readonly field?: string
  readonly description?: string
  readonly initialValue?: string
  readonly confirm?: string
}

interface ActivePrompt extends PromptOptions {
  readonly resolve: (value: string | null) => void
}

interface DialogState {
  prompt: ActivePrompt | null
  openPrompt: (options: PromptOptions) => Promise<string | null>
  finishPrompt: (value: string | null) => void
}

export const useDialogStore = create<DialogState>((set, get) => ({
  prompt: null,
  openPrompt: (options) =>
    new Promise<string | null>((resolve) => {
      const existing = get().prompt
      if (existing) existing.resolve(null)
      set({ prompt: { ...options, resolve } })
    }),
  finishPrompt: (value) => {
    const active = get().prompt
    if (!active) return
    set({ prompt: null })
    active.resolve(value)
  },
}))

export function promptUser(options: PromptOptions): Promise<string | null> {
  return useDialogStore.getState().openPrompt(options)
}
