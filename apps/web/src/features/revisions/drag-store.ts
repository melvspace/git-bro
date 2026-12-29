import type { Change, Revision } from '@git-bro/contracts'
import { create } from 'zustand'

export type DragPayload =
  | { readonly kind: 'revision'; readonly repoRoot: string; readonly revision: Revision }
  | { readonly kind: 'files'; readonly repoRoot: string; readonly files: readonly Change[] }

interface DragState {
  payload: DragPayload | null
  start: (payload: DragPayload) => void
  clear: () => void
}

export const useDragStore = create<DragState>((set) => ({
  payload: null,
  start: (payload) => set({ payload }),
  clear: () => set({ payload: null }),
}))
