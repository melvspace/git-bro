import {
  REF_GROUPS,
  buildRefTree,
  isSectionNode,
  visibleRefNodes,
  type RepositorySnapshot,
  type Revision,
  type Worktree,
} from '@git3/contracts'
import { FileDiff, ListFilter } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CountBadge } from '../../components/ui/CountBadge'
import { SearchField } from '../../components/ui/SearchField'
import { usePreferencesStore } from '../../state/preferences-store'
import { THEME_COLORS } from '../../utils/colors'
import type { RevisionDropHandler } from '../revisions/RevisionHandle'
import { RefNodeRow } from './RefNodeRow'
import { WorktreeRow } from './WorktreeRow'

function collectParentFolders(refPath: string): string[] {
  const result: string[] = []
  let p = refPath
  while (p.lastIndexOf('/') > 4) {
    p = p.slice(0, p.lastIndexOf('/'))
    result.push(p)
  }
  return result
}

export function ReferencePanel({
  repo,
  changesSelected,
  onChanges,
  onRef,
  onBranch,
  onCompare,
  onWorktree,
  onMenu,
  onStash,
  onViewStash,
  onDrop,
  onPublish,
}: {
  repo: RepositorySnapshot
  changesSelected: boolean
  onChanges: () => void
  onRef: (ref: string) => void
  onBranch: (ref: string) => void
  onCompare: (ref: string) => void
  onWorktree: (wt: Worktree) => void
  onMenu: (ref: string, pos: { x: number; y: number }) => void
  onStash: (stash: string, pos: { x: number; y: number }) => void
  onViewStash: (stash: string) => void
  onDrop: RevisionDropHandler
  onPublish: (source: Revision, remote: string) => void
}) {
  const prefKey = `folders:${repo.root}`
  const currentRef = `refs/heads/${repo.branch}`
  const listRef = useRef<HTMLDivElement | null>(null)
  const [filterText, setFilterText] = useState('')

  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const saved = usePreferencesStore.getState().getStrings(prefKey)
    if (saved.length === 0) {
      return new Set(
        [...REF_GROUPS.map((g) => g.prefix), ...collectParentFolders(currentRef)],
      )
    }
    const next = new Set(saved.slice(1))
    if (saved[0] === 'v1') next.add('worktrees')
    return next
  })

  const prevBranchRef = useRef(repo.branch)
  useEffect(() => {
    if (prevBranchRef.current !== repo.branch) {
      prevBranchRef.current = repo.branch
      setExpanded((prev) => {
        const next = new Set(prev)
        for (const folder of collectParentFolders(`refs/heads/${repo.branch}`)) {
          next.add(folder)
        }
        return next
      })
    }
  }, [repo.branch])

  const filtering = filterText.trim().length > 0

  const rows = useMemo(() => {
    const tree = buildRefTree(Object.keys(repo.refs), repo.stashes, {
      filter: filterText.trim(),
      remotes: repo.remotes,
      worktrees: repo.worktrees,
    })

    return visibleRefNodes(
      tree,
      expanded,
      filtering,
    ).filter(
      (node) => !isSectionNode(node) || node.count > 0 || node.folders.size > 0,
    )
  }, [repo.refs, repo.stashes, repo.remotes, repo.worktrees, filterText, expanded, filtering])

  const handleToggle = (folderPath: string) => {
    const next = new Set(expanded)

    if (next.has(folderPath)) {
      next.delete(folderPath)
    } else {
      next.add(folderPath)
    }

    setExpanded(next)
    usePreferencesStore.getState().save(prefKey, ['v2', ...next])
  }

  return (
    <aside aria-label="References" className="flex h-full w-full flex-col bg-panel">
      <SearchField
        value={filterText}
        onChange={(v) => {
          setFilterText(v)

          if (listRef.current) listRef.current.scrollTop = 0
        }}
        placeholder="Filter refs"
        icon={ListFilter}
        clearLabel="Clear ref filter"
      />

      <div className="h-px shrink-0 bg-edge" />

      <button
        type="button"
        onClick={onChanges}
        aria-pressed={changesSelected}
        className={[
          'flex h-[34px] w-full shrink-0 cursor-pointer items-center gap-2 px-3 text-left transition-colors',
          changesSelected ? 'bg-raised/80' : 'hover:bg-hover/50',
        ].join(' ')}
      >
        <FileDiff size={16} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">
          Working tree
        </span>
        <CountBadge
          count={repo.tree.count}
          color={repo.tree.hasConflicts ? THEME_COLORS.accent : THEME_COLORS.silver}
        />
      </button>

      <div className="h-px shrink-0 bg-edge" />

      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden py-1.5">
        {rows.length === 0 ? (
          <div className="p-4 text-[13px] text-muted" role="status">
            {filtering ? 'No matching refs' : 'No branches or tags yet'}
          </div>
        ) : (
          rows.map((node, index) =>
            node.worktree ? (
              <WorktreeRow
                key={`wt:${node.worktree.path}`}
                worktree={node.worktree}
                current={node.worktree.path === repo.root}
                onOpen={() => onWorktree(node.worktree!)}
              />
            ) : (
              <RefNodeRow
                key={`${node.group}:${node.path}`}
                repo={repo}
                node={node}
                firstSection={index === 0}
                currentRef={currentRef}
                expanded={expanded.has(node.path)}
                filtering={filtering}
                onToggle={handleToggle}
                onRef={onRef}
                onBranch={onBranch}
                onCompare={onCompare}
                onWorktree={onWorktree}
                onMenu={onMenu}
                onStash={onStash}
                onViewStash={onViewStash}
                onDrop={onDrop}
                onPublish={onPublish}
              />
            ),
          )
        )}
      </div>
    </aside>
  )
}
