import type { LucideIcon } from 'lucide-react'
import { hexAlpha } from '../../utils/colors'

export function LabelChip({
  label,
  icon: Icon,
  color,
  maxWidth = 166,
}: {
  label: string
  icon: LucideIcon
  color: string
  maxWidth?: number
}) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded px-1.5 py-[2px] text-[11px] font-semibold leading-[1.35] shrink-0"
      style={{
        maxWidth,
        backgroundColor: hexAlpha(color, 0.14),
        color,
      }}
    >
      <Icon size={12} className="shrink-0" style={{ color }} />
      <span className="truncate">{label}</span>
    </span>
  )
}
