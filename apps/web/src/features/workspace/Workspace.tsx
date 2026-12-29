import type { Commit, RepositorySnapshot, Worktree } from '@git-bro/contracts'
import { Loader2, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../api/client'
import { useTabsStore } from '../../state/tabs-store'
import { ChangesSidebar } from '../changes/ChangesSidebar'
import { ConflictModal } from '../conflict/ConflictModal'
import { CommitDetailsPanel } from '../details/CommitDetailsPanel'
import { ComparisonModal } from '../dialogs/ComparisonModal'
import { PushDialog } from '../dialogs/PushDialog'
import { TrackingBranchModal } from '../dialogs/TrackingBranchModal'
import { DiffModal } from '../diff/DiffModal'
import { HistoryPanel, type HistoryPanelHandle } from '../history/HistoryPanel'
import { ReferencePanel } from '../refs/ReferencePanel'
import type { WorkspaceShortcutHandlers } from '../shell/useGlobalShortcuts'
import {
  openCommitMenu,
  openReferenceMenu,
  openStashMenu,
  type GitMenuCallbacks,
} from './git-menus'
import { useWorkspaceActions } from './useWorkspaceActions'
import {
  COMPACT_PANELS_WIDTH,
  SINGLE_PANE_WIDTH,
  WorkspacePanels,
} from './WorkspacePanels'
import { WorkspaceStatusBar } from './WorkspaceStatusBar'
import { WorkspaceToolbar } from './WorkspaceToolbar'

export function Workspace({
  path,
  active,
  onOpenWorktree,
  onRegisterShortcuts,
}: {
  path: string
  active: boolean
  onOpenWorktree: (wt: Worktree) => Promise<void>
  onRegisterShortcuts: (path: string, handlers: WorkspaceShortcutHandlers | null) => void
}) {
  const historyRef = useRef<HistoryPanelHandle | null>(null)
  const fileFilterRef = useRef<HTMLInputElement | null>(null)
  const loadTokenRef = useRef(0)

  const [repo, setRepo] = useState<RepositorySnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [selectedCommit, setSelectedCommit] = useState<Commit | null>(null)
  const [commitMessage, setCommitMessage] = useState('')
  const [amend, setAmend] = useState(false)
  const [showRefs, setShowRefs] = useState(true)
  const [showDetails, setShowDetails] = useState(true)
  const [overlay, setOverlay] = useState(false)
  const [panelWidth, setPanelWidth] = useState(1200)

  const setSnapshot = useTabsStore((s) => s.setSnapshot)

  const loadRepo = useCallback(async () => {
    const token = ++loadTokenRef.current
    setLoading(true)
    try {
      const snapshot = await api.openRepo(path)
      if (token !== loadTokenRef.current) return
      if (snapshot.root !== path) {
        throw new Error(`The repository at ${path} is no longer available.`)
      }
      setRepo(snapshot)
      setError(null)
      setSnapshot(path, snapshot)
    } catch (err) {
      if (token !== loadTokenRef.current) return
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      if (token === loadTokenRef.current) setLoading(false)
    }
  }, [path, setSnapshot])

  const refresh = useCallback(() => {
    if (!busy) {
      void loadRepo()
    }
  }, [busy, loadRepo])

  useEffect(() => {
    void loadRepo()
  }, [loadRepo])

  // Refresh when tab becomes active or window regains focus
  const prevActiveRef = useRef(active)
  useEffect(() => {
    if (active && !prevActiveRef.current) {
      refresh()
    }
    prevActiveRef.current = active
  }, [active, refresh])

  useEffect(() => {
    if (!active) return
    const onFocus = () => refresh()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [active, refresh])

  const pickCommit = useCallback((commit: Commit | null) => {
    setSelectedCommit(commit)
    setOverlay(false)
    setShowDetails(true)
  }, [])

  const resetCommitForm = useCallback(() => {
    setCommitMessage('')
    setAmend(false)
  }, [])

  const actions = useWorkspaceActions({
    repoPath: path,
    repo,
    busy,
    setBusy,
    refresh,
    onClearSelection: () => setSelectedCommit(null),
    onResetCommitForm: resetCommitForm,
    onEnsureDetailsVisible: () => setShowDetails(true),
    onOpenWorktree,
  })

  useEffect(() => {
    onRegisterShortcuts(path, {
      refresh,
      focusSearch: () => {
        setOverlay(false)
        if (panelWidth < SINGLE_PANE_WIDTH) setShowDetails(false)
        requestAnimationFrame(() => historyRef.current?.focusSearch())
      },
      focusFiles: () => {
        setOverlay(false)
        setShowDetails(true)
        requestAnimationFrame(() => fileFilterRef.current?.focus())
      },
    })
    return () => onRegisterShortcuts(path, null)
  }, [path, refresh, panelWidth, onRegisterShortcuts])

  const menuCallbacks: GitMenuCallbacks = useMemo(
    () => ({
      execute: actions.execute,
      runAction: actions.runAction,
      named: actions.named,
      openPush: (source, remote) => actions.setPushDialog({ source, remote }),
      showRefHistory: (refName) => historyRef.current?.showRef(refName),
      activateBranch: actions.activateBranch,
      viewStash: (stash) => actions.openDiff(stash, () => api.stashDiff(path, stash)),
    }),
    [actions, path],
  )

  if (error && !repo) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-base p-6 text-center">
        <p className="max-w-lg text-[13px] text-ink select-text">{error}</p>
        <button
          type="button"
          onClick={refresh}
          className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium text-ink hover:bg-hover cursor-pointer"
        >
          <RefreshCw size={15} />
          <span>Retry</span>
        </button>
      </div>
    )
  }

  if (!repo) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-base">
        <Loader2 size={22} className="animate-spin text-muted" />
      </div>
    )
  }

  const toggleRefs = () => {
    if (panelWidth < COMPACT_PANELS_WIDTH) {
      setOverlay((v) => !v)
    } else {
      setShowRefs((v) => !v)
    }
  }

  return (
    <div
      className={[
        'flex h-full w-full flex-col bg-base',
        busy ? 'pointer-events-none opacity-90' : '',
      ].join(' ')}
    >
      <WorkspaceToolbar
        repo={repo}
        width={panelWidth}
        showDetails={showDetails}
        onToggleRefs={toggleRefs}
        onFetch={() => void actions.execute(['fetch', '--all'])}
        onPull={() => void actions.execute(['pull', '--ff-only'])}
        onPush={(source) => actions.setPushDialog({ source })}
        onNewBranch={() => void actions.named('branch')}
        onNewTag={() => void actions.named('tag')}
        onStash={() => void actions.stashChanges()}
        onShowChanges={() => pickCommit(null)}
        onRefresh={refresh}
        onToggleDetails={() => setShowDetails((v) => !v)}
      />

      {busy || loading ? (
        <div className="relative h-[2px] w-full shrink-0 overflow-hidden bg-edge">
          <div className="animate-indeterminate absolute inset-y-0 w-1/3 bg-accent" />
        </div>
      ) : (
        <div className="h-px shrink-0 bg-edge" />
      )}

      <WorkspacePanels
        showRefs={showRefs}
        showDetails={showDetails}
        overlay={overlay}
        onDismissOverlay={() => setOverlay(false)}
        onWidthChange={setPanelWidth}
        references={
          <ReferencePanel
            repo={repo}
            changesSelected={selectedCommit === null}
            onChanges={() => pickCommit(null)}
            onRef={(refName) => historyRef.current?.reveal(refName)}
            onBranch={(refName) => void actions.activateBranch(refName)}
            onWorktree={(wt) => void actions.navigateWorktree(wt)}
            onMenu={(refName, pos) => openReferenceMenu(repo, refName, pos, menuCallbacks)}
            onStash={(stash, pos) => openStashMenu(repo, stash, pos, menuCallbacks)}
            onDrop={actions.handleRevisionDrop}
            onPublish={(source, remote) => actions.setPushDialog({ source, remote })}
          />
        }
        graph={
          <HistoryPanel
            ref={historyRef}
            repo={repo}
            selectedCommitId={selectedCommit?.id ?? null}
            onSelect={pickCommit}
            onMenu={(commit, pos) => openCommitMenu(repo, commit, pos, menuCallbacks)}
            onRefMenu={(refName, pos) => openReferenceMenu(repo, refName, pos, menuCallbacks)}
            onBranch={(refName) => void actions.activateBranch(refName)}
            onDrop={actions.handleRevisionDrop}
          />
        }
        details={
          selectedCommit ? (
            <CommitDetailsPanel
              key={selectedCommit.id}
              repoRoot={repo.root}
              commit={selectedCommit}
              filterInputRef={fileFilterRef}
              onClose={() => pickCommit(null)}
              onViewFile={(filePath) =>
                void actions.openDiff(filePath, () =>
                  api.commitFileDiff(repo.root, selectedCommit.id, filePath),
                )
              }
            />
          ) : (
            <ChangesSidebar
              repo={repo}
              message={commitMessage}
              amend={amend}
              filterInputRef={fileFilterRef}
              onMessageChange={setCommitMessage}
              onAmendChange={setAmend}
              onMoveFiles={(files) => void actions.moveFiles(files)}
              onViewFile={(change) => {
                if (change.status === 'U') {
                  void actions.openConflict(change)
                } else {
                  void actions.openDiff(
                    change.path,
                    () => api.workingDiff(repo.root, change),
                    change,
                  )
                }
              }}
              onCommit={(text, isAmend) =>
                void actions.execute(
                  [
                    'commit',
                    ...(isAmend ? ['--amend'] : []),
                    ...(text.length === 0 ? ['--no-edit'] : ['-m', text]),
                  ],
                  { confirm: isAmend ? 'Replace the last commit?' : undefined, reset: true },
                )
              }
              onContinueOperation={() => {
                if (repo.operation) void actions.execute([repo.operation, '--continue'])
              }}
              onAbortOperation={() => {
                if (repo.operation) {
                  void actions.execute([repo.operation, '--abort'], {
                    confirm: `Abort ${repo.operation} and discard conflict resolutions?`,
                  })
                }
              }}
            />
          )
        }
      />

      <WorkspaceStatusBar path={path} repo={repo} />

      {actions.diffDialog && (
        <DiffModal
          path={actions.diffDialog.path}
          diff={actions.diffDialog.diff}
          change={actions.diffDialog.change}
          onClose={() => actions.setDiffDialog(null)}
          onApply={(lines) => void actions.applyDiffSelection(lines)}
        />
      )}

      {actions.conflictDialog && (
        <ConflictModal
          session={actions.conflictDialog.session}
          onClose={() => actions.setConflictDialog(null)}
          onSave={(choices) => void actions.saveConflictChoices(choices)}
        />
      )}

      {actions.pushDialog && (
        <PushDialog
          repo={repo}
          source={actions.pushDialog.source}
          initialRemote={actions.pushDialog.remote}
          onClose={() => actions.setPushDialog(null)}
          onConfirm={(plan) => void actions.confirmPush(plan)}
        />
      )}

      {actions.compareDialog && (
        <ComparisonModal
          repoRoot={repo.root}
          action={actions.compareDialog}
          onClose={() => actions.setCompareDialog(null)}
          onViewFile={(filePath) =>
            void actions.openDiff(filePath, () =>
              api.compareFileDiff(
                repo.root,
                actions.compareDialog!.target.id,
                actions.compareDialog!.source.id,
                filePath,
              ),
            )
          }
        />
      )}

      {actions.trackingBranches && (
        <TrackingBranchModal
          branches={actions.trackingBranches}
          onClose={() => actions.setTrackingBranches(null)}
          onSelect={(localRef) => {
            actions.setTrackingBranches(null)
            void actions.switchLocalBranch(localRef)
          }}
        />
      )}
    </div>
  )
}
