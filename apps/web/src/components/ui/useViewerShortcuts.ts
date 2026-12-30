import { useEffect, type RefObject } from 'react'
import { useMenuStore } from '../../state/menu-store'

export interface ViewerNavigation {
  index: number
  count: number
  previous?: () => void
  next?: () => void
  stageNext?: () => void
}

export function useViewerShortcuts(
  container: RefObject<HTMLElement | null>,
  onClose: () => void,
  navigation?: ViewerNavigation,
) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat) return

      let action: (() => void) | undefined

      if (event.key === 'Escape') {
        action = onClose
      } else if (
        event.altKey &&
        !(
          event.target instanceof HTMLElement &&
          event.target.closest('input, textarea, select')
        )
      ) {
        if (event.key === 'ArrowLeft') action = navigation?.previous
        if (event.key === 'ArrowRight') action = navigation?.next
      }

      if (
        !action ||
        !container.current ||
        container.current.closest('[inert]') ||
        useMenuStore.getState().menu ||
        document.querySelector('[role="dialog"]')
      ) {
        return
      }

      event.preventDefault()
      action()
    }

    window.addEventListener('keydown', onKeyDown)

    return () => window.removeEventListener('keydown', onKeyDown)
  }, [container, onClose, navigation])
}
