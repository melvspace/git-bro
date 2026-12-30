import { ZoomIn, ZoomOut } from 'lucide-react'
import { MAX_UI_SCALE, MIN_UI_SCALE, usePreferencesStore } from '../../state/preferences-store'

export function ScaleControl({ isMac }: { isMac: boolean }) {
  const scale = usePreferencesStore((s) => s.getScale())
  const stepScale = usePreferencesStore((s) => s.stepScale)
  const setScale = usePreferencesStore((s) => s.setScale)
  const mod = isMac ? 'Cmd' : 'Ctrl'

  return (
    <div role="group" aria-label="UI scale" className="flex h-full items-center">
      <button
        type="button"
        title={`Zoom out (${mod}+-)`}
        disabled={scale <= MIN_UI_SCALE}
        onClick={() => stepScale(-1)}
        className="icon-button w-6 min-[440px]:w-7"
      >
        <ZoomOut size={14} />
      </button>
      <button
        type="button"
        title={`Reset to 100% (${mod}+0)`}
        onClick={() => setScale(100)}
        className="button-plain w-[42px] px-0 font-mono text-[12px] text-muted tabular-nums enabled:hover:text-ink"
      >
        {scale}%
      </button>
      <button
        type="button"
        title={`Zoom in (${mod}+=)`}
        disabled={scale >= MAX_UI_SCALE}
        onClick={() => stepScale(1)}
        className="icon-button w-6 min-[440px]:w-7"
      >
        <ZoomIn size={14} />
      </button>
    </div>
  )
}
