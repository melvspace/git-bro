import type { LucideIcon } from 'lucide-react'
import { create } from 'zustand'

export interface MenuHeadingItem {
  readonly caption?: string
  readonly title: string
  readonly icon: LucideIcon
  readonly color?: string
}

export interface MenuActionItem {
  readonly label: string
  readonly icon: LucideIcon
  readonly onSelect: () => void
  readonly help?: string
  readonly shortcut?: string
  readonly iconColor?: string
  readonly enabled?: boolean
  readonly destructive?: boolean
  readonly confirmLabel?: string
  readonly dividerBefore?: boolean
}

export interface ActiveMenu {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly headers?: readonly MenuHeadingItem[]
  readonly actions: readonly MenuActionItem[]
}

interface MenuState {
  menu: ActiveMenu | null
  open: (menu: ActiveMenu) => void
  close: () => void
}

export const useMenuStore = create<MenuState>((set) => ({
  menu: null,
  open: (menu) => set({ menu }),
  close: () => set({ menu: null }),
}))

export function openContextMenu(menu: Omit<ActiveMenu, 'width'> & { width?: number }) {
  useMenuStore.getState().open({ ...menu, width: menu.width ?? 256 })
}
