import type { Change, WorkingTree } from '@git3/contracts'
import { Check, GitMerge, Minus, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { CountBadge } from '../../components/ui/CountBadge'
import { THEME_COLORS } from '../../utils/colors'
import { FileLabel } from '../files/FileLabel'
import { openFileContextMenu } from '../files/FileStatRow'
import { useDragStore } from '../revisions/drag-store'

function statusMeta(status: string): { description: string; color: string } {
  switch (status) {
    case 'D':
      return { description: 'Deleted', color: THEME_COLORS.accent }
    case 'U':
      return { description: 'Unresolved conflict', color: THEME_COLORS.accent }
    case 'A':
      return { description: 'Added', color: THEME_COLORS.green }
    case '?':
      return { description: 'Untracked', color: THEME_COLORS.green }
    case 'M':
      return { description: 'Modified', color: THEME_COLORS.blue }
    case 'T':
      return { description: 'File type changed', color: THEME_COLORS.blue }
    default:
      return { description: 'Changed', color: THEME_COLORS.muted }
  }
}

export function ChangePane({
  repoRoot,
  tree,
  staged,
  files,
  activePath,
  filtered,
  onView,
  onMove,
}: {
  repoRoot: string
  tree: WorkingTree
  staged: boolean
  files: readonly Change[]
  activePath?: string | null
  filtered: boolean
  onView: (change: Change) => void
  onMove: (files: readonly Change[]) => void
}) {
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(() => new Set())
  const [anchor, setAnchor] = useState<number | null>(null)
  const [dropHover, setDropHover] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const resumeIndex = useRef<number | null>(null)

  const focusRow = (index: number) => {
    const row = listRef.current?.querySelector<HTMLButtonElement>(
      `[data-file-index="${index}"]`,
    )
    row?.focus()
  }

  useEffect(() => {
    const index = resumeIndex.current
    resumeIndex.current = null

    if (index !== null && files.length) {
      requestAnimationFrame(() => focusRow(Math.min(index, files.length - 1)))
    }

    setAnchor(null)
    setSelectedPaths((prev) => {
      if (prev.size === 0) return prev
      const valid = new Set(files.map((f) => f.path))
      const next = new Set<string>()
      for (const p of prev) {
        if (valid.has(p)) next.add(p)
      }
      return next.size === prev.size ? prev : next
    })
  }, [files])

  const verb = staged ? 'Unstage' : 'Stage'
  const title = staged ? 'Staged' : 'Unstaged'
  const selection = files.filter((f) => selectedPaths.has(f.path))
  const count = selection.length
  const canMove = (count ? selection : files).every((file) => file.status !== 'U')
  const ActionIcon = staged ? Minus : Plus

  const handleRowClick = (index: number, e: React.MouseEvent) => {
    const file = files[index]!
    if (e.shiftKey && anchor !== null) {
      const first = Math.min(index, anchor)
      const last = Math.max(index, anchor)
      setSelectedPaths(new Set(files.slice(first, last + 1).map((f) => f.path)))
      return
    }

    setAnchor(index)

    if (e.ctrlKey || e.metaKey) {
      setSelectedPaths((prev) => {
        const next = new Set(prev)
        if (next.has(file.path)) {
          next.delete(file.path)
        } else {
          next.add(file.path)
        }
        return next
      })
      return
    }

    if (selectedPaths.size > 0) setSelectedPaths(new Set())
    onView(file)
  }

  const canAcceptFiles = () => {
    const payload = useDragStore.getState().payload
    return (
      payload?.kind === 'files' &&
      payload.repoRoot === repoRoot &&
      payload.files.length > 0 &&
      payload.files[0]!.staged !== staged &&
      payload.files.every((c) => c.status !== 'U')
    )
  }

  return (
    <div
      onDragOver={(e) => {
        if (!canAcceptFiles()) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        if (!dropHover) setDropHover(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
        setDropHover(false)
      }}
      onDrop={(e) => {
        setDropHover(false)
        if (!canAcceptFiles()) return
        e.preventDefault()
        e.stopPropagation()
        const payload = useDragStore.getState().payload
        useDragStore.getState().clear()
        if (payload?.kind === 'files') {
          onMove(payload.files)
        }
      }}
      className={[
        'flex h-full min-h-0 flex-col bg-panel',
        dropHover ? 'ring-2 ring-inset ring-accent bg-accent/10' : '',
      ].join(' ')}
    >
      <div className="flex h-[34px] shrink-0 items-center gap-1.5 border-b border-edge bg-raised/80 pl-3 pr-1.5">
        <span className="min-w-0 truncate text-[13px] font-semibold">
          {dropHover ? `Drop to ${verb.toLowerCase()}` : title}
        </span>
        <CountBadge
          count={files.length}
          color={staged ? THEME_COLORS.green : THEME_COLORS.silver}
        />
        <div className="flex-1" />
        {count > 0 && (
          <button
            type="button"
            title="Clear selection"
            onClick={() => setSelectedPaths(new Set())}
            className="icon-button size-6"
          >
            <X size={14} />
          </button>
        )}

        {files.length > 0 && canMove && (
          <button
            type="button"
            title={
              count
                ? `${verb} selected files`
                : filtered
                  ? `${verb} matching files`
                  : undefined
            }
            onClick={() => onMove(count > 0 ? selection : files)}
            className="button-plain h-7 gap-1 px-2 text-[12px] text-silver enabled:hover:text-ink"
          >
            <ActionIcon size={13} />
            {count > 0 || filtered
              ? `${verb} ${count > 0 ? count : files.length}`
              : `${verb} all`}
          </button>
        )}
      </div>

      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        {files.length === 0 ? (
          <div className="flex h-full items-center justify-center px-4 text-center text-[12px] text-muted">
            {filtered
              ? 'No matching files'
              : staged
                ? 'Drop files here to stage'
                : tree.count === 0
                  ? 'Working tree clean'
                  : 'No unstaged changes'}
          </div>
        ) : (
          files.map((file, index) => {
            const chosen = selectedPaths.has(file.path)
            const isViewing = activePath === file.path
            const activeFiles = chosen ? selection : [file]
            const meta = statusMeta(file.status)
            const isConflict = file.status === 'U'
            const movable = chosen ? canMove : !isConflict

            return (
              <div
                key={`${file.staged ? 's' : 'u'}:${file.path}`}
                draggable={movable}
                onDragStart={(e) => {
                  if (!movable) return

                  useDragStore.getState().start({
                    kind: 'files',
                    repoRoot,
                    files: activeFiles,
                  })
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData(
                    'application/x-git3-files',
                    String(activeFiles.length),
                  )
                }}
                onDragEnd={() => {
                  useDragStore.getState().clear()
                }}
                onContextMenu={(e) => {
                  e.preventDefault()
                  openFileContextMenu({
                    x: e.clientX,
                    y: e.clientY,
                    path: file.path,
                    onView: () => onView(file),
                    viewLabel: isConflict ? 'Resolve conflict…' : 'View changes',
                    moveAction: !movable
                      ? undefined
                      : {
                          label:
                            activeFiles.length === 1
                              ? `${verb} file`
                              : `${verb} ${activeFiles.length} files`,
                          icon: staged ? Minus : Plus,
                          onSelect: () => onMove(activeFiles),
                        },
                  })
                }}
                className={[
                  'group flex h-[30px] items-center border-l-2 pr-1 transition-colors',
                  isViewing
                    ? 'border-l-blue bg-blue/12'
                    : chosen
                      ? 'border-l-transparent bg-blue/10'
                      : 'border-l-transparent hover:bg-hover/50',
                ].join(' ')}
              >
                <button
                  type="button"
                  data-file-index={index}
                  aria-keyshortcuts={movable ? 'Space' : undefined}
                  aria-description={`${meta.description} · ${file.path}`}
                  aria-current={isViewing ? 'true' : undefined}
                  aria-pressed={chosen}
                  onClick={(e) => handleRowClick(index, e)}
                  onKeyDown={(e) => {
                    if (e.altKey || e.ctrlKey || e.metaKey) return

                    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                      e.preventDefault()
                      focusRow(index + (e.key === 'ArrowDown' ? 1 : -1))
                    }

                    if (e.key === ' ' && movable) {
                      e.preventDefault()

                      if (e.repeat) return

                      resumeIndex.current = index
                      onMove(activeFiles)
                    }
                  }}
                  className="flex h-full min-w-0 flex-1 items-center text-left outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent cursor-pointer"
                >
                  {chosen ? (
                    <Check size={15} className="mx-[8px] shrink-0 text-blue" />
                  ) : (
                    <span
                      aria-hidden="true"
                      title={meta.description}
                      className="w-[31px] shrink-0 text-center font-mono text-[12px] font-bold"
                      style={{ color: meta.color }}
                    >
                      {file.status}
                    </span>
                  )}

                  <span className="min-w-0 flex-1">
                    <FileLabel path={file.path} />
                  </span>
                </button>

                {isConflict ? (
                  <button
                    type="button"
                    title="Resolve conflict"
                    aria-label={`Resolve conflict in ${file.path}`}
                    onClick={() => onView(file)}
                    className="button-plain h-6 gap-1 px-2 text-[12px] text-danger enabled:hover:bg-accent/10"
                  >
                    <GitMerge size={12} />
                    <span>Resolve</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    title={
                      activeFiles.length > 1
                        ? `${verb} ${activeFiles.length} selected files (Space)`
                        : `${verb} file (Space)`
                    }
                    aria-label={
                      activeFiles.length > 1
                        ? `${verb} ${activeFiles.length} selected files`
                        : `${verb} ${file.path}`
                    }
                    disabled={!movable}
                    onClick={() => onMove(activeFiles)}
                    className="icon-button size-6"
                  >
                    <ActionIcon size={15} />
                  </button>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
