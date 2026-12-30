import type { Change, WorkingTree } from '@git3/contracts'
import { ListFilter } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { shortcutLabel } from '../../api/bridge'
import { SearchField } from '../../components/ui/SearchField'
import { SplitHandle } from '../../components/ui/SplitHandle'
import { usePreferencesStore } from '../../state/preferences-store'
import { ChangePane } from './ChangePane'

export function ChangePanes({
  repoRoot,
  tree,
  activeChange,
  filterInputRef,
  onView,
  onMove,
  onVisibleFiles,
}: {
  repoRoot: string
  tree: WorkingTree
  activeChange?: { readonly path: string; readonly staged: boolean } | null
  filterInputRef?: RefObject<HTMLInputElement | null>
  onView: (change: Change) => void
  onMove: (files: readonly Change[]) => void
  onVisibleFiles?: (files: readonly Change[]) => void
}) {
  const splitContainerRef = useRef<HTMLDivElement | null>(null)
  const [splitHeight, setSplitHeight] = useState(400)
  const [ratio, setRatio] = useState<number>(
    () => (usePreferencesStore.getState().getInt('stageSplit') ?? 55) / 100,
  )
  const ratioRef = useRef(ratio)
  ratioRef.current = ratio

  const [filterText, setFilterText] = useState('')

  useEffect(() => {
    const el = splitContainerRef.current
    if (!el) return
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.height > 0) setSplitHeight(entry.contentRect.height)
      }
    })
    observer.observe(el)
    if (el.clientHeight > 0) setSplitHeight(el.clientHeight)
    return () => observer.disconnect()
  }, [])

  const filter = filterText.trim().toLowerCase()
  const unstaged = useMemo(
    () =>
      filter.length === 0
        ? tree.unstaged
        : tree.unstaged.filter((f) => f.path.toLowerCase().includes(filter)),
    [tree.unstaged, filter],
  )
  const staged = useMemo(
    () =>
      filter.length === 0
        ? tree.staged
        : tree.staged.filter((f) => f.path.toLowerCase().includes(filter)),
    [tree.staged, filter],
  )

  const visible = activeChange?.staged ? staged : unstaged

  useEffect(() => {
    onVisibleFiles?.(visible)
  }, [onVisibleFiles, visible])

  const usableHeight = Math.max(152, splitHeight - 1)
  const minPane = Math.min(76, usableHeight / 2)
  const topHeight = Math.min(usableHeight - minPane, Math.max(minPane, usableHeight * ratio))

  const handleDrag = (delta: number) => {
    if (usableHeight <= 2 * minPane) return
    const currentTop = Math.min(
      usableHeight - minPane,
      Math.max(minPane, usableHeight * ratioRef.current),
    )
    const nextTop = Math.min(usableHeight - minPane, Math.max(minPane, currentTop + delta))
    const nextRatio = nextTop / usableHeight
    ratioRef.current = nextRatio
    setRatio(nextRatio)
  }

  const handleEnd = () => {
    usePreferencesStore.getState().save('stageSplit', Math.round(ratioRef.current * 100))
  }

  const handleReset = () => {
    ratioRef.current = 0.55
    setRatio(0.55)
    usePreferencesStore.getState().save('stageSplit', 55)
  }

  return (
    <div className="flex min-h-[192px] flex-1 flex-col">
      <SearchField
        inputRef={filterInputRef}
        value={filterText}
        onChange={setFilterText}
        placeholder="Filter files by path"
        icon={ListFilter}
        clearLabel="Clear file filter"
        shortcut={shortcutLabel('P')}
      />
      <div className="h-px shrink-0 bg-edge" />

      <div
        ref={splitContainerRef}
        className="relative flex min-h-[153px] flex-1 flex-col overflow-hidden"
      >
        <div style={{ height: topHeight }} className="shrink-0 overflow-hidden">
          <ChangePane
            repoRoot={repoRoot}
            tree={tree}
            staged={false}
            files={unstaged}
            activePath={activeChange && !activeChange.staged ? activeChange.path : null}
            filtered={filter.length > 0}
            onView={onView}
            onMove={onMove}
          />
        </div>
        <div className="h-px shrink-0 bg-edge" />
        <div className="min-h-0 flex-1 overflow-hidden">
          <ChangePane
            repoRoot={repoRoot}
            tree={tree}
            staged={true}
            files={staged}
            activePath={activeChange && activeChange.staged ? activeChange.path : null}
            filtered={filter.length > 0}
            onView={onView}
            onMove={onMove}
          />
        </div>
        <SplitHandle
          axis="vertical"
          label="Resize unstaged files"
          min={minPane}
          max={usableHeight - minPane}
          offset={topHeight}
          onDrag={handleDrag}
          onEnd={handleEnd}
          onReset={handleReset}
        />
      </div>
    </div>
  )
}
