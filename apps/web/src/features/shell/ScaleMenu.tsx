import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import { openContextMenu } from '../../state/menu-store'
import { MAX_UI_SCALE, MIN_UI_SCALE, usePreferencesStore } from '../../state/preferences-store'

export function ScaleMenu({ isMac }: { isMac: boolean }) {
  const scale = usePreferencesStore((s) => s.getScale())
  const stepScale = usePreferencesStore((s) => s.stepScale)
  const setScale = usePreferencesStore((s) => s.setScale)
  const mod = isMac ? 'Cmd' : 'Ctrl'

  const handleOpen = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    openContextMenu({
      x: rect.left,
      y: rect.bottom + 4,
      width: 212,
      actions: [
        {
          label: 'Zoom in',
          icon: ZoomIn,
          shortcut: `${mod}+=`,
          enabled: scale < MAX_UI_SCALE,
          onSelect: () => stepScale(1),
        },
        {
          label: 'Zoom out',
          icon: ZoomOut,
          shortcut: `${mod}+-`,
          enabled: scale > MIN_UI_SCALE,
          onSelect: () => stepScale(-1),
        },
        {
          label: 'Reset to 100%',
          icon: RotateCcw,
          shortcut: `${mod}+0`,
          dividerBefore: true,
          onSelect: () => setScale(100),
        },
      ],
    })
  }

  return (
    <button
      type="button"
      title="UI scale • Ctrl + wheel"
      onClick={handleOpen}
      className="inline-flex h-8 items-center rounded-md px-2.5 font-mono text-[12px] text-muted hover:bg-hover hover:text-ink cursor-pointer tabular-nums"
    >
      {scale}%
    </button>
  )
}
