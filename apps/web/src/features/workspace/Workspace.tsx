import {
  getRevisionActions,
  refRevision,
  type Change,
  type Commit,
  type RepositorySnapshot,
  type RevisionAction,
  type Worktree,
} from '@git3/contracts'
import { AlertCircle, FolderX, Loader2, RefreshCw } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../api/client'
import { ProgressLine } from '../../components/ui/ProgressLine'
import { useTabsStore } from '../../state/tabs-store'
import { notify } from '../../state/toast-store'
import { basename } from '../../utils/paths'
import { ChangesSidebar } from '../changes/ChangesSidebar'
import { ConflictPane } from '../conflict/ConflictPane'
import { CommitDetailsPanel } from '../details/CommitDetailsPanel'
import { ComparisonPanel } from '../details/ComparisonPanel'
import { HistoryPanel, type HistoryPanelHandle } from '../history/HistoryPanel'
import { ReferencePanel } from '../refs/ReferencePanel'
import type { WorkspaceShortcutHandlers } from '../shell/useGlobalShortcuts'
import {
  openCommitMenu,
  openReferenceMenu,
  openStashMenu,
  type GitMenuCallbacks,
} from './git-menus'
import { PreviewStatus } from './PreviewStatus'
import { useBranchActions } from './useBranchActions'
import { useCenterViewer } from './useCenterViewer'
import { WorkspaceActionBar } from './WorkspaceActionBar'
import { COMPACT_PANELS_WIDTH, SINGLE_PANE_WIDTH, WorkspacePanels } from './WorkspacePanels'
import { WorkspaceToolbar } from './WorkspaceToolbar'

const DiffPane = lazy(async () => {
  const module = await import('../diff/DiffPane')

  return { default: module.DiffPane }
})

type RightPaneMode =
  | { readonly kind: 'changes' }
  | { readonly kind: 'commit'; readonly commit: Commit }
  | { readonly kind: 'compare'; readonly action: RevisionAction }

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
  const [rightMode, setRightMode] = useState<RightPaneMode>({ kind: 'changes' })
  const [visibleFiles, setVisibleFiles] = useState<readonly (Change | string)[]>([])
  const [commitMessage, setCommitMessage] = useState('')
  const [amend, setAmend] = useState(false)
  const [showRefs, setShowRefs] = useState(true)
  const [wideDetails, setWideDetails] = useState(true)
  const [singleDetails, setSingleDetails] = useState(true)
  const [overlay, setOverlay] = useState(false)
  const [panelWidth, setPanelWidth] = useState(1200)
  const singlePane = panelWidth < SINGLE_PANE_WIDTH
  const showDetails = singlePane ? singleDetails : wideDetails

  const showFileList = useCallback(() => {
    setSingleDetails(true)
    setWideDetails(true)
  }, [])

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
    if (!busy) void loadRepo()
  }, [busy, loadRepo])

  const perform = useCallback(
    async (task: () => Promise<void>) => {
      if (busy) return

      setBusy(true)

      try {
        await task()
      } catch (err) {
        notify(err)
      } finally {
        await loadRepo()
        setBusy(false)
      }
    },
    [busy, loadRepo],
  )

  useEffect(() => {
    void loadRepo()

    return () => {
      loadTokenRef.current += 1
    }
  }, [loadRepo])

  const prevActiveRef = useRef(active)
  useEffect(() => {
    if (active && !prevActiveRef.current) refresh()
    prevActiveRef.current = active
  }, [active, refresh])

  useEffect(() => {
    if (!active) return
    const onFocus = () => refresh()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [active, refresh])

  useEffect(() => {
    setAmend(false)
  }, [repo?.currentRef, repo?.head])

  const finishPreview = useCallback(() => setSingleDetails(true), [])
  const viewer = useCenterViewer({
    repoPath: path,
    tree: repo?.tree,
    perform,
    onFinished: finishPreview,
  })
  const { closeCenterView } = viewer

  const clearSelection = useCallback(() => {
    setRightMode({ kind: 'changes' })
    closeCenterView()
  }, [closeCenterView])

  const pickCommit = useCallback(
    (commit: Commit | null) => {
      setRightMode(commit ? { kind: 'commit', commit } : { kind: 'changes' })
      setOverlay(false)
      showFileList()
      closeCenterView()
    },
    [closeCenterView, showFileList],
  )

  const startCompare = useCallback(
    (action: RevisionAction) => {
      setRightMode({ kind: 'compare', action })
      setOverlay(false)
      showFileList()
      closeCenterView()
    },
    [showFileList, closeCenterView],
  )

  const resetCommitForm = useCallback(() => {
    setCommitMessage('')
    setAmend(false)
  }, [])

  const dismissOverlay = useCallback(() => setOverlay(false), [])

  const branchActions = useBranchActions({
    repoPath: path,
    repo,
    busy,
    perform,
    onClearSelection: clearSelection,
    onResetCommitForm: resetCommitForm,
    onShowAction: dismissOverlay,
    onEnsureDetailsVisible: showFileList,
    onStartCompare: startCompare,
    onOpenWorktree,
  })

  useEffect(() => {
    onRegisterShortcuts(path, {
      refresh,
      focusSearch: () => {
        setOverlay(false)
        closeCenterView()
        setSingleDetails(false)
        requestAnimationFrame(() => historyRef.current?.focusSearch())
      },
      focusFiles: () => {
        setOverlay(false)
        showFileList()
        requestAnimationFrame(() => {
          fileFilterRef.current?.focus()
          fileFilterRef.current?.select()
        })
      },
    })

    return () => onRegisterShortcuts(path, null)
  }, [path, refresh, showFileList, onRegisterShortcuts, closeCenterView])

  const menuCallbacks: GitMenuCallbacks = useMemo(
    () => ({
      execute: branchActions.execute,
      runAction: branchActions.runAction,
      named: branchActions.named,
      openPush: (source, remote) => branchActions.showAction(
        { kind: 'push', source, remote },
      ),
      renameBranch: (name) => branchActions.showAction({ kind: 'rename', name }),
      showRefHistory: (refName) => {
        setOverlay(false)
        setSingleDetails(false)
        closeCenterView()
        requestAnimationFrame(() => historyRef.current?.showRef(refName))
      },
      activateBranch: branchActions.activateBranch,
      viewStash: (stash) => {
        setOverlay(false)
        setSingleDetails(false)

        return viewer.openDiff(stash, () => api.stashDiff(path, stash))
      },
    }),
    [branchActions, viewer, path, closeCenterView],
  )

  if (error && !repo) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 overflow-y-auto p-6 text-center">
        <FolderX className="shrink-0 text-muted" size={30} />
        <h1 className="text-[15px] font-semibold">Couldn’t open repository</h1>
        <p className="max-w-full truncate text-silver select-text" title={path}>
          {path}
        </p>
        <p role="alert" className="max-w-lg text-muted select-text [overflow-wrap:anywhere]">
          {error}
        </p>
        <button type="button" onClick={refresh} disabled={loading} className="button-plain">
          <RefreshCw size={15} />
          <span>Retry</span>
        </button>
      </div>
    )
  }

  if (!repo) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-base">
        <Loader2
          role="status"
          aria-label="Opening repository"
          size={22}
          className="animate-spin text-muted"
        />
      </div>
    )
  }

  const toggleRefs = () => {
    if (panelWidth < COMPACT_PANELS_WIDTH) setOverlay((v) => !v)
    else setShowRefs((v) => !v)
  }

  const selectedCommitId = rightMode.kind === 'commit' ? rightMode.commit.id : null
  const refsOpen = panelWidth < COMPACT_PANELS_WIDTH ? overlay : showRefs
  const activeDiffPath = viewer.centerView?.path
  const activeWorkingChange = viewer.centerView?.change
  const backLabel = singlePane
    ? rightMode.kind === 'commit'
      ? 'Commit'
      : rightMode.kind === 'compare'
        ? 'Compare'
        : 'Changes'
    : 'Graph'

  const openFile = (file: Change | string) => {
    setSingleDetails(false)

    if (typeof file !== 'string') {
      if (file.status === 'U') {
        void viewer.openConflict(file)
      } else {
        void viewer.openDiff(
          file.path,
          () => api.workingDiff(repo.root, file),
          file,
        )
      }
    } else if (rightMode.kind === 'commit') {
      void viewer.openDiff(file, () =>
        api.commitFileDiff(
          repo.root,
          rightMode.commit.id,
          file,
        ),
      )
    } else if (rightMode.kind === 'compare') {
      void viewer.openDiff(file, () =>
        api.compareFileDiff(
          repo.root,
          rightMode.action.target.id,
          rightMode.action.source.id,
          file,
        ),
      )
    }
  }

  const fileIndex = activeDiffPath
    ? visibleFiles.findIndex((file) =>
        typeof file === 'string'
          ? file === activeDiffPath
          : file.path === activeWorkingChange?.path,
      )
    : -1
  const previousFile = fileIndex > 0 ? visibleFiles[fileIndex - 1] : undefined
  const nextFile = fileIndex >= 0 ? visibleFiles[fileIndex + 1] : undefined
  const openNext = nextFile ? () => openFile(nextFile) : undefined
  const navigation =
    fileIndex >= 0 && visibleFiles.length > 1
      ? {
          index: fileIndex,
          count: visibleFiles.length,
          previous: previousFile ? () => openFile(previousFile) : undefined,
          next: openNext,
          stageNext:
            activeWorkingChange && openNext
              ? () => void viewer.moveFiles([activeWorkingChange], openNext)
              : undefined,
        }
      : undefined

  const handleCloseCenterView = () => {
    closeCenterView()
    setSingleDetails(true)
  }

  const handleShowGraph = () => {
    setOverlay(false)
    closeCenterView()
    setSingleDetails(false)
  }

  return (
    <div
      className="flex h-full w-full flex-col bg-base"
      aria-busy={loading || busy}
      inert={busy}
    >
      <h1 className="sr-only">
        {basename(path)} · {repo.branch}
      </h1>
      {branchActions.action ? (
        <WorkspaceActionBar
          repo={repo}
          action={branchActions.action}
          onClose={branchActions.closeAction}
          onExecute={(args) => {
            void branchActions.execute(args, { finishAction: true })
          }}
          onSwitch={(ref) => void branchActions.switchLocalBranch(ref)}
          onWorktree={(wt) => {
            branchActions.closeAction()
            void branchActions.navigateWorktree(wt)
          }}
          onPush={(plan) => void branchActions.confirmPush(plan)}
        />
      ) : (
        <WorkspaceToolbar
          repo={repo}
          width={panelWidth}
          refsOpen={refsOpen}
          changesSelected={rightMode.kind === 'changes'}
          detailsKind={rightMode.kind}
          centerOpen={Boolean(viewer.centerView)}
          showDetails={showDetails}
          onToggleRefs={toggleRefs}
          onFetch={() => void branchActions.execute(['fetch', '--all'])}
          onPull={() => void branchActions.execute(['pull', '--ff-only'])}
          onPush={(source) => branchActions.showAction({ kind: 'push', source })}
          onNewBranch={() => void branchActions.named('branch')}
          onNewTag={() => void branchActions.named('tag')}
          onStash={() => void branchActions.execute(['stash', 'push', '-u'])}
          onNameStash={() => branchActions.showAction({ kind: 'stash' })}
          onShowGraph={handleShowGraph}
          onShowChanges={() => pickCommit(null)}
          onRefresh={refresh}
          onToggleDetails={() => {
            setOverlay(false)

            if (singlePane) setSingleDetails((v) => !v)
            else setWideDetails((v) => !v)
          }}
        />
      )}

      <ProgressLine active={busy || loading} label={busy ? 'Running Git' : 'Refreshing'} />
      {error && (
        <div role="alert" className="flex shrink-0 items-center gap-2 bg-accent/10 px-3 py-1">
          <AlertCircle size={16} className="shrink-0 text-accent" />
          <span title={error} className="min-w-0 flex-1 truncate select-text">
            Refresh failed. Showing the last snapshot. {error}
          </span>
          <button type="button" className="button-plain h-7" onClick={refresh}>
            Retry
          </button>
        </div>
      )}

      <WorkspacePanels
        showRefs={showRefs}
        showDetails={showDetails}
        overlay={overlay}
        onDismissOverlay={dismissOverlay}
        onWidthChange={setPanelWidth}
        references={
          <ReferencePanel
            repo={repo}
            changesSelected={showDetails && rightMode.kind === 'changes'}
            onChanges={() => pickCommit(null)}
            onRef={(refName) => {
              setOverlay(false)
              setSingleDetails(false)
              closeCenterView()
              requestAnimationFrame(() => historyRef.current?.reveal(refName))
            }}
            onBranch={(refName) => {
              setOverlay(false)
              void branchActions.activateBranch(refName)
            }}
            onCompare={(refName) => {
              if (!repo.currentRef || !repo.refs[repo.currentRef]) return

              const comparison = getRevisionActions(
                repo,
                refRevision(repo, refName),
                refRevision(repo, repo.currentRef),
              ).find((action) => action.kind === 'compare')

              if (comparison) startCompare(comparison)
            }}
            onWorktree={(wt) => {
              setOverlay(false)
              void branchActions.navigateWorktree(wt)
            }}
            onMenu={(refName, pos) => openReferenceMenu(repo, refName, pos, menuCallbacks)}
            onStash={(stash, pos) => openStashMenu(repo, stash, pos, menuCallbacks)}
            onViewStash={(stash) => void menuCallbacks.viewStash(stash)}
            onDrop={branchActions.handleRevisionDrop}
            onPublish={(source, remote) => {
              setOverlay(false)
              branchActions.showAction({ kind: 'push', source, remote })
            }}
          />
        }
        graph={
          <div className="flex h-full w-full min-w-0 flex-col">
            <div className={viewer.centerView ? 'hidden' : 'flex h-full w-full min-w-0'}>
              <HistoryPanel
                ref={historyRef}
                repo={repo}
                selectedCommitId={selectedCommitId}
                onSelect={pickCommit}
                onMenu={(commit, pos) => openCommitMenu(repo, commit, pos, menuCallbacks)}
                onRefMenu={(refName, pos) =>
                  openReferenceMenu(
                    repo,
                    refName,
                    pos,
                    menuCallbacks,
                  )
                }
                onBranch={(refName) => void branchActions.activateBranch(refName)}
                onDrop={branchActions.handleRevisionDrop}
              />
            </div>

            {viewer.centerView?.kind === 'diff' && (
              <Suspense
                fallback={
                  <PreviewStatus
                    view={{ kind: 'loading', path: viewer.centerView.path }}
                    backLabel={backLabel}
                    onClose={handleCloseCenterView}
                  />
                }
              >
                <DiffPane
                  path={viewer.centerView.path}
                  diff={viewer.centerView.diff}
                  change={viewer.centerView.change}
                  backLabel={backLabel}
                  onClose={handleCloseCenterView}
                  onApply={(lines) => void viewer.applyDiffSelection(lines)}
                  navigation={navigation}
                />
              </Suspense>
            )}

            {viewer.centerView?.kind === 'conflict' && (
              <ConflictPane
                session={viewer.centerView.session}
                initialChoices={viewer.initialChoices}
                onChoicesChange={viewer.rememberChoices}
                backLabel={backLabel}
                onClose={handleCloseCenterView}
                onSave={(choices) => void viewer.saveConflictChoices(choices)}
              />
            )}

            {viewer.centerView &&
              viewer.centerView.kind !== 'conflict' &&
              viewer.centerView.kind !== 'diff' && (
                <PreviewStatus
                  view={viewer.centerView}
                  backLabel={backLabel}
                  onClose={handleCloseCenterView}
                  onStage={() => {
                    if (viewer.centerView?.kind === 'manual') {
                      void viewer.moveFiles([viewer.centerView.change])
                    }
                  }}
                />
              )}
          </div>
        }
        details={
          rightMode.kind === 'commit' ? (
            <CommitDetailsPanel
              key={rightMode.commit.id}
              repoRoot={repo.root}
              commit={rightMode.commit}
              activePath={activeDiffPath}
              filterInputRef={fileFilterRef}
              onClose={() => pickCommit(null)}
              onVisibleFiles={setVisibleFiles}
              onViewFile={openFile}
            />
          ) : rightMode.kind === 'compare' ? (
            <ComparisonPanel
              key={`${rightMode.action.target.id}:${rightMode.action.source.id}`}
              repoRoot={repo.root}
              action={rightMode.action}
              activePath={activeDiffPath}
              filterInputRef={fileFilterRef}
              onClose={() => pickCommit(null)}
              onVisibleFiles={setVisibleFiles}
              onViewFile={openFile}
            />
          ) : (
            <ChangesSidebar
              repo={repo}
              message={commitMessage}
              amend={amend}
              activeChange={activeWorkingChange}
              filterInputRef={fileFilterRef}
              onMessageChange={setCommitMessage}
              onAmendChange={setAmend}
              onMoveFiles={(files) => void viewer.moveFiles(files)}
              onVisibleFiles={setVisibleFiles}
              onViewFile={openFile}
              onCommit={(text, isAmend) =>
                void branchActions.execute(
                  [
                    'commit',
                    ...(isAmend ? ['--amend'] : []),
                    ...(text.length === 0 ? ['--no-edit'] : ['-m', text]),
                  ],
                  { reset: true },
                )
              }
              onContinueOperation={() => {
                if (repo.operation) void branchActions.execute([repo.operation, '--continue'])
              }}
              onAbortOperation={() => {
                if (repo.operation) {
                  void branchActions.execute([repo.operation, '--abort'])
                }
              }}
            />
          )
        }
      />
    </div>
  )
}
