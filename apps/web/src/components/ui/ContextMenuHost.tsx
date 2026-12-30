import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useMenuStore, type MenuActionItem } from '../../state/menu-store'
import { THEME_COLORS } from '../../utils/colors'

const MARGIN = 8

function menuPosition(origin: number, extent: number, viewport: number) {
  return Math.max(MARGIN, Math.min(origin, viewport - extent - MARGIN))
}

export function ContextMenuHost() {
  const menu = useMenuStore((s) => s.menu)
  const close = useMenuStore((s) => s.close)
  const panelRef = useRef<HTMLDivElement>(null)
  const [pending, setPending] = useState<MenuActionItem | null>(null)

  useLayoutEffect(() => {
    const panel = panelRef.current

    if (!menu || !panel) return

    setPending(null)
    const trigger = document.activeElement

    const position = () => {
      const { width, height } = panel.getBoundingClientRect()
      const left = menuPosition(
        menu.x,
        width,
        window.innerWidth,
      )
      const top = menuPosition(
        menu.y,
        height,
        window.innerHeight,
      )

      panel.style.left = `${left}px`
      panel.style.top = `${top}px`
    }

    panel.scrollTop = 0
    position()
    panel.focus({ preventScroll: true })
    window.addEventListener('resize', position)
    window.addEventListener('blur', close)

    return () => {
      window.removeEventListener('resize', position)
      window.removeEventListener('blur', close)

      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true })
      }
    }
  }, [menu, close])

  if (!menu) return null

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    event.stopPropagation()

    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault()
      close()

      return
    }

    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:enabled',
      ),
    )

    if (!items.length) return

    const index = items.findIndex((item) => item === document.activeElement)
    let next: number

    switch (event.key) {
      case 'Home':
        next = 0
        break
      case 'End':
        next = items.length - 1
        break
      case 'ArrowDown':
        next = (index + 1) % items.length
        break
      case 'ArrowUp':
        next = index <= 0 ? items.length - 1 : index - 1
        break
      default:
        return
    }

    event.preventDefault()
    items[next]?.focus()
  }

  return (
    <div
      role="region"
      aria-label="Context actions"
      className="fixed inset-0 z-50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div
        ref={panelRef}
        role="menu"
        aria-label={menu.headers?.[0]?.title ?? 'Actions'}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        style={{ width: menu.width }}
        className="fixed max-h-[calc(100vh-16px)] max-w-[calc(100vw-16px)] overflow-y-auto rounded-lg border border-border bg-raised p-1 shadow-2xl"
      >
        {menu.headers && menu.headers.length > 0 && (
          <div className="mb-1 border-b border-border py-1.5">
            {menu.headers.map((header, idx) => {
              const Icon = header.icon

              return (
                <div
                  key={`${header.title}-${idx}`}
                  className="flex items-center gap-2 px-2.5 py-0.5"
                  title={header.title}
                >
                  {header.caption && (
                    <span className="w-12 shrink-0 text-[10px] font-bold uppercase tracking-wider text-muted">
                      {header.caption}
                    </span>
                  )}
                  <Icon
                    size={14}
                    className="shrink-0"
                    style={{ color: header.color ?? THEME_COLORS.muted }}
                  />
                  <span className="min-w-0 truncate text-[12px] font-semibold">
                    {header.title}
                  </span>
                </div>
              )
            })}
          </div>
        )}

        {menu.actions.map((action, idx) => {
          const Icon = action.icon

          if (action === pending) {
            return (
              <div key="confirmation" role="none">
                {action.dividerBefore && <div className="my-1 h-px bg-border" />}
                <div className="flex h-8 items-center justify-between gap-1">
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    autoFocus
                    className="button-plain h-7 flex-1 text-[12px]"
                    onClick={close}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    className="button-primary h-7 flex-1 text-[12px]"
                    onClick={() => {
                      close()
                      action.onSelect()
                    }}
                  >
                    <Icon size={14} />
                    {action.confirmLabel}
                  </button>
                </div>
              </div>
            )
          }

          return (
            <div key={`${action.label}-${idx}`} role="none">
              {action.dividerBefore && <div className="my-1 h-px bg-border" />}
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={action.enabled === false}
                title={action.help ?? action.label}
                onPointerMove={(e) => {
                  if (document.activeElement !== e.currentTarget) {
                    e.currentTarget.focus({ preventScroll: true })
                  }
                }}
                onClick={() => {
                  if (action.confirmLabel) {
                    setPending(action)

                    return
                  }

                  close()
                  action.onSelect()
                }}
                className={[
                  'flex min-h-8 w-full cursor-pointer items-center gap-2.5 rounded-[5px] px-2.5 py-1 text-left text-[13px] focus:bg-hover disabled:text-muted',
                  action.destructive ? 'text-danger' : 'text-ink',
                ].join(' ')}
              >
                <Icon
                  size={15}
                  className="shrink-0"
                  color={
                    action.destructive
                      ? 'currentColor'
                      : (action.iconColor ?? THEME_COLORS.muted)
                  }
                />
                <span className="min-w-0 flex-1 truncate">{action.label}</span>
                {action.shortcut && (
                  <span className="shrink-0 font-mono text-[11px] text-muted">
                    {action.shortcut}
                  </span>
                )}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
