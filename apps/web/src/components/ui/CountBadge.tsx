import { hexAlpha, THEME_COLORS } from '../../utils/colors'

export function CountBadge({
  count,
  color = THEME_COLORS.muted,
}: {
  count: number
  color?: string
}) {
  return (
    <span
      className="inline-flex min-w-5 items-center justify-center rounded-md px-1.5 py-0.5 font-mono text-[11px] leading-tight tabular-nums"
      style={{
        backgroundColor: count === 0 ? 'transparent' : hexAlpha(color, 0.12),
        color: count === 0 ? THEME_COLORS.muted : color,
      }}
    >
      {count}
    </span>
  )
}
