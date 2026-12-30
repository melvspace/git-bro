import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Trash2 } from 'lucide-react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ContextMenuHost } from '../components/ui/ContextMenuHost'
import { openContextMenu, useMenuStore } from '../state/menu-store'

afterEach(() => {
  cleanup()
  useMenuStore.getState().close()
  vi.restoreAllMocks()
})

describe('Actions at the point of selection', () => {
  it('requires an explicit destructive choice in the same menu and handles keyboard dismissal', () => {
    const remove = vi.fn()
    openContextMenu({
      x: 50,
      y: 30,
      actions: [
        { label: 'Unavailable', icon: Trash2, enabled: false, onSelect: vi.fn() },
        { label: 'Delete…', icon: Trash2, onSelect: remove, confirmLabel: 'Delete branch' },
      ],
    })

    render(<ContextMenuHost />)
    const menu = screen.getByRole('menu')
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    const trigger = screen.getByRole('menuitem', { name: 'Delete…' })

    expect(document.activeElement).toBe(trigger)
    fireEvent.click(trigger)
    expect(remove).not.toHaveBeenCalled()
    expect(screen.getByRole('menu')).toBe(menu)
    expect(document.activeElement).toBe(
      screen.getByRole('menuitem', { name: 'Cancel' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete branch' }))
    expect(remove).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).toBeNull()
  })
})
