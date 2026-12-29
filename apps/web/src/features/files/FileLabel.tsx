import { posixBasename, posixDirname } from '../../utils/paths'

export function FileLabel({ path }: { path: string }) {
  const dir = posixDirname(path)
  return (
    <span title={path} className="flex min-w-0 items-baseline gap-2">
      <span className="truncate text-[13px] text-ink">{posixBasename(path)}</span>
      {dir !== '.' && (
        <span className="min-w-0 shrink truncate text-[11px] text-muted">{dir}</span>
      )}
    </span>
  )
}
