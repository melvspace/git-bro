export const THEME_COLORS = {
  base: '#17181b',
  panel: '#1e2024',
  raised: '#282b30',
  edge: '#34373e',
  border: '#42454c',
  hover: '#393c43',
  muted: '#adb1bb',
  ink: '#ebedf0',
  accent: '#ff775d',
  green: '#85cda0',
  blue: '#87b4ed',
  silver: '#c2c7d0',
} as const

export const CHART_COLORS = [
  '#639ff0',
  '#74bf8f',
  '#ed896f',
  '#cc7892',
  '#94a9c2',
  '#a4bc76',
] as const

export function hexAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  const r = Number.parseInt(clean.slice(0, 2), 16)
  const g = Number.parseInt(clean.slice(2, 4), 16)
  const b = Number.parseInt(clean.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}
