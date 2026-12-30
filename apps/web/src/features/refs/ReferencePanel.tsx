import {
  REF_GROUPS,
  buildRefTree,
  isSectionNode,
  visibleRefNodes,
  type RefGroupId,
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
import { RefSections } from './RefSections'
import type { RefSection } from './section-layout'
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
  const [hiddenMatches, setHiddenMatches] = useState<Set<RefGroupId>>(new Set())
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

  const filter = filterText.trim()
  const tree = useMemo(
    () => buildRefTree(
      Object.keys(repo.refs),
      repo.stashes,
      { filter, remotes: repo.remotes, worktrees: repo.worktrees },
    ),
    [repo.refs, repo.stashes, repo.remotes, repo.worktrees, filter],
  )

  const sections = useMemo(() => {
    const groups: RefSection[] = []
    const visible = visibleRefNodes(
      tree,
      expanded,
      Boolean(filter),
    )

    for (const node of visible) {
      if (isSectionNode(node)) {
        groups.push({ header: node, rows: [] })
      } else if (!hiddenMatches.has(node.group)) {
        groups.at(-1)!.rows.push(node)
      }
    }

    const hasRefs = groups.some(({ header }) => header.count || header.folders.size)

    return hasRefs ? groups : []
  }, [tree, expanded, filter, hiddenMatches])

  const toggleFolder = (path: string, open = expanded.has(path)) => {
    const next = new Set(expanded)

    if (open) next.delete(path)
    else next.add(path)

    setExpanded(next)
    usePreferencesStore.getState().save(prefKey, ['v2', ...next])
  }

  const toggleSection = (group: RefGroupId, open: boolean) => {
    if (!filter) return toggleFolder(group, open)

    const next = new Set(hiddenMatches)

    if (open) next.add(group)
    else next.delete(group)

    setHiddenMatches(next)
  }

  return (
    <aside aria-label="References" className="flex h-full w-full flex-col bg-panel">
      <SearchField
        value={filterText}
        onChange={(v) => {
          setFilterText(v)
          setHiddenMatches(new Set())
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

      <RefSections
        key={repo.root}
        sections={sections}
        root={repo.root}
        currentRef={currentRef}
        filter={filter}
        onToggle={toggleSection}
        renderRow={(node) => {
          const worktree = node.worktree

          if (worktree) {
            return (
              <WorktreeRow
                worktree={worktree}
                current={worktree.path === repo.root}
                onOpen={() => onWorktree(worktree)}
              />
            )
          }

          return (
            <RefNodeRow
              repo={repo}
              node={node}
              currentRef={currentRef}
              expanded={expanded.has(node.path)}
              filtering={Boolean(filter)}
              onToggle={toggleFolder}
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
          )
        }}
      />
    </aside>
  )
}
