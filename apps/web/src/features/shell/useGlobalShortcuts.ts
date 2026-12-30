import { useEffect } from 'react'
import { useMenuStore } from '../../state/menu-store'
import { usePreferencesStore } from '../../state/preferences-store'

export interface WorkspaceShortcutHandlers {
  readonly refresh: () => void
  readonly focusSearch: () => void
  readonly focusFiles: () => void
}

export function useGlobalShortcuts({
  isMac,
  hasActiveTab,
  onOpen,
  onNewTab,
  onCloseTab,
  onAdjacentTab,
  getActiveWorkspace,
}: {
  isMac: boolean
  hasActiveTab: boolean
  onOpen: () => void
  onNewTab: () => void
  onCloseTab: () => void
  onAdjacentTab: (delta: number) => void
  getActiveWorkspace: () => WorkspaceShortcutHandlers | null
}) {
  const stepScale = usePreferencesStore((s) => s.stepScale)
  const setScale = usePreferencesStore((s) => s.setScale)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || useMenuStore.getState().menu) return

      const mod = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
      const key = e.key.toLowerCase()

      if (document.querySelector('[role="dialog"]')) {
        if (e.key === 'F5' || (mod && ['o', 't', 'w', 'f', 'p'].includes(key))) {
          e.preventDefault()
        }

        return
      }

      if (e.key === 'F5' && hasActiveTab) {
        e.preventDefault()
        getActiveWorkspace()?.refresh()
        return
      }

      if (e.ctrlKey && e.key === 'Tab') {
        e.preventDefault()
        onAdjacentTab(e.shiftKey ? -1 : 1)
        return
      }

      if (!mod) return

      if (key === 'o') {
        e.preventDefault()
        onOpen()
      } else if (key === 't') {
        e.preventDefault()
        onNewTab()
      } else if (key === 'w' && hasActiveTab) {
        e.preventDefault()
        onCloseTab()
      } else if (key === 'f' && hasActiveTab) {
        e.preventDefault()
        getActiveWorkspace()?.focusSearch()
      } else if (key === 'p' && hasActiveTab) {
        e.preventDefault()
        getActiveWorkspace()?.focusFiles()
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault()
        stepScale(1)
      } else if (e.key === '-') {
        e.preventDefault()
        stepScale(-1)
      } else if (e.key === '0') {
        e.preventDefault()
        setScale(100)
      }
    }

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey || e.deltaY === 0) return
      e.preventDefault()
      stepScale(e.deltaY < 0 ? 1 : -1)
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('wheel', onWheel)
    }
  }, [
    isMac,
    hasActiveTab,
    onOpen,
    onNewTab,
    onCloseTab,
    onAdjacentTab,
    getActiveWorkspace,
    stepScale,
    setScale,
  ])
}
