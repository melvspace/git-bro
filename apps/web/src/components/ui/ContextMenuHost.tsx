import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useMenuStore } from '../../state/menu-store'
import { THEME_COLORS } from '../../utils/colors'

export function ContextMenuHost() {
  const menu = useMenuStore((s) => s.menu)
  const close = useMenuStore((s) => s.close)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const [activeIndex, setActiveIndex] = useState(-1)

  useEffect(() => {
    setActiveIndex(-1)
    setPos(menu ? { x: menu.x, y: menu.y } : null)
  }, [menu])

  useLayoutEffect(() => {
    if (!menu || !panelRef.current) return
    const rect = panelRef.current.getBoundingClientRect()
    const pad = 8
    const clampedX = Math.max(pad, Math.min(menu.x, window.innerWidth - rect.width - pad))
    const clampedY = Math.max(pad, Math.min(menu.y, window.innerHeight - rect.height - pad))
    setPos({ x: clampedX, y: clampedY })
  }, [menu])

  useEffect(() => {
    if (!menu) return

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
        return
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const delta = e.key === 'ArrowDown' ? 1 : -1
        const enabledIndices = menu.actions
          .map((a, i) => (a.enabled !== false ? i : -1))
          .filter((i) => i >= 0)
        if (enabledIndices.length === 0) return
        const currentPos = enabledIndices.indexOf(activeIndex)
        const nextPos =
          currentPos < 0
            ? delta > 0
              ? 0
              : enabledIndices.length - 1
            : (currentPos + delta + enabledIndices.length) % enabledIndices.length
        setActiveIndex(enabledIndices[nextPos]!)
        return
      }
      if (e.key === 'Enter' && activeIndex >= 0) {
        e.preventDefault()
        const action = menu.actions[activeIndex]
        if (action && action.enabled !== false) {
          close()
          action.onSelect()
        }
      }
    }

    const onBlur = () => close()
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('blur', onBlur)
    }
  }, [menu, activeIndex, close])

  if (!menu) return null

  return (
    <div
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
        style={{
          left: pos?.x ?? menu.x,
          top: pos?.y ?? menu.y,
          width: menu.width,
        }}
        className="fixed max-h-[80vh] overflow-y-auto rounded-lg border border-border bg-raised p-1.5 shadow-2xl"
      >
        {menu.headers && menu.headers.length > 0 && (
          <div className="mb-1 border-b border-edge pb-1.5 pt-0.5">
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
                  <span className="truncate text-[12px] font-semibold text-ink">
                    {header.title}
                  </span>
                </div>
              )
            })}
          </div>
        )}

        {menu.actions.map((action, idx) => {
          const enabled = action.enabled !== false
          const Icon = action.icon
          const color = !enabled
            ? 'rgba(164, 168, 177, 0.55)'
            : action.destructive
              ? THEME_COLORS.accent
              : THEME_COLORS.ink
          const iconColor =
            action.destructive || !enabled ? color : (action.iconColor ?? THEME_COLORS.muted)

          return (
            <div key={`${action.label}-${idx}`}>
              {action.dividerBefore && <div className="my-1 h-px bg-edge" />}
              <button
                type="button"
                role="menuitem"
                disabled={!enabled}
                title={action.help}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  if (!enabled) return
                  close()
                  action.onSelect()
                }}
                className={[
                  'flex h-8 w-full items-center gap-2.5 rounded-[5px] px-2.5 text-left text-[13px] transition-colors',
                  enabled ? 'cursor-pointer' : 'cursor-default',
                  activeIndex === idx && enabled ? 'bg-hover' : 'hover:bg-hover',
                ].join(' ')}
                style={{ color }}
              >
                <Icon size={15} className="shrink-0" style={{ color: iconColor }} />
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
