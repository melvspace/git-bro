import type { Worktree } from '@git3/contracts'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getDesktopBridge, isMacPlatform, loadBootstrap } from './api/bridge'
import { api } from './api/client'
import { ContextMenuHost } from './components/ui/ContextMenuHost'
import { PromptDialogHost } from './components/ui/PromptDialogHost'
import { StatusMessage } from './components/ui/StatusMessage'
import { HomeView } from './features/shell/HomeView'
import { RepositoryDropOverlay } from './features/shell/RepositoryDropOverlay'
import { TopBar } from './features/shell/TopBar'
import {
  useGlobalShortcuts,
  type WorkspaceShortcutHandlers,
} from './features/shell/useGlobalShortcuts'
import { Workspace } from './features/workspace/Workspace'
import { WorkspaceStatusBar } from './features/workspace/WorkspaceStatusBar'
import { promptUser } from './state/dialog-store'
import { usePreferencesStore } from './state/preferences-store'
import { computeTabLabels, useTabsStore } from './state/tabs-store'
import { notify, useToastStore } from './state/toast-store'

export function App() {
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [isMac, setIsMac] = useState(false)
  const workspaceRefs = useRef<Map<string, WorkspaceShortcutHandlers>>(new Map())

  const paths = useTabsStore((s) => s.paths)
  const active = useTabsStore((s) => s.active)
  const recent = useTabsStore((s) => s.recent)
  const snapshots = useTabsStore((s) => s.snapshots)
  const selectTab = useTabsStore((s) => s.select)
  const closeTab = useTabsStore((s) => s.close)
  const moveTab = useTabsStore((s) => s.move)
  const selectAdjacent = useTabsStore((s) => s.selectAdjacent)
  const recordRecent = useTabsStore((s) => s.recordRecent)
  const removeRecent = useTabsStore((s) => s.removeRecent)
  const hydrateTabs = useTabsStore((s) => s.hydrate)

  const registerShortcuts = useCallback(
    (tabPath: string, handlers: WorkspaceShortcutHandlers | null) => {
      if (handlers) {
        workspaceRefs.current.set(tabPath, handlers)
      } else {
        workspaceRefs.current.delete(tabPath)
      }
    },
    [],
  )

  const openRepository = useCallback(
    async (directory?: string, remote?: string) => {
      if (busy) return
      setBusy(true)
      try {
        let targetDir = directory ?? null
        if (!targetDir) {
          const bridge = getDesktopBridge()
          if (bridge) {
            targetDir = await bridge.pickDirectory({
              title: remote ? 'Clone into empty folder' : 'Open Git repository',
              buttonLabel: remote ? 'Clone into this empty folder' : 'Open',
            })
          } else {
            targetDir = await promptUser({
              title: remote ? 'Destination folder' : 'Open repository',
              field: 'Absolute repository path',
              confirm: remote ? 'Clone' : 'Open',
            })
          }
        }
        if (!targetDir) return

        const root = remote
          ? await api.cloneRepo(remote, targetDir)
          : await api.resolveRoot(targetDir)

        recordRecent(root)
        selectTab(root)
      } catch (err) {
        notify(err)
      } finally {
        setBusy(false)
      }
    },
    [busy, recordRecent, selectTab],
  )

  const cloneRepository = useCallback(async () => {
    const remote = await promptUser({
      title: 'Clone repository',
      field: 'SSH or HTTPS URL',
      description: 'Choose an empty destination folder in the next step.',
      confirm: 'Choose folder',
    })
    if (remote) {
      await openRepository(undefined, remote)
    }
  }, [openRepository])

  useEffect(() => {
    useToastStore.getState().clear()
  }, [active])

  const openWorktree = useCallback(
    async (wt: Worktree) => {
      if (useTabsStore.getState().paths.includes(wt.path)) {
        selectTab(wt.path)
        return
      }
      await openRepository(wt.path)
    },
    [openRepository, selectTab],
  )

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const boot = await loadBootstrap()
      if (cancelled) return
      setIsMac(isMacPlatform(boot.platform))

      await usePreferencesStore.getState().load()
      if (cancelled) return

      const prefs = usePreferencesStore.getState()
      hydrateTabs(prefs.getStrings('session'), prefs.getStrings('recent'))
      setReady(true)

      if (boot.initialPath) {
        await openRepository(boot.initialPath)
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const labels = useMemo(() => computeTabLabels(paths, active, snapshots), [paths, active, snapshots])

  useGlobalShortcuts({
    isMac,
    hasActiveTab: active !== null,
    onOpen: () => void openRepository(),
    onNewTab: () => selectTab(null),
    onCloseTab: () => {
      if (active) closeTab(active)
    },
    onAdjacentTab: selectAdjacent,
    getActiveWorkspace: () => (active ? (workspaceRefs.current.get(active) ?? null) : null),
  })

  if (!ready) {
    return <div className="h-full w-full bg-base" />
  }

  return (
    <RepositoryDropOverlay onOpenDirectory={(dir) => openRepository(dir)}>
      <TopBar
        paths={paths}
        labels={labels}
        active={active}
        busy={busy}
        isMac={isMac}
        onHome={() => selectTab(null)}
        onSelect={selectTab}
        onClose={closeTab}
        onMove={moveTab}
        onOpen={() => void openRepository()}
        onClone={() => void cloneRepository()}
      />

      <main className="relative min-h-0 flex-1 overflow-hidden">
        {active === null && (
          <HomeView
            recent={recent}
            onOpen={() => void openRepository()}
            onClone={() => void cloneRepository()}
            onOpenRecent={(p) => void openRepository(p)}
            onRemoveRecent={removeRecent}
          />
        )}

        {paths.map((tabPath) => (
          <div
            key={tabPath}
            className={tabPath === active ? 'h-full w-full' : 'hidden'}
          >
            <Workspace
              path={tabPath}
              active={tabPath === active}
              onOpenWorktree={openWorktree}
              onRegisterShortcuts={registerShortcuts}
            />
          </div>
        ))}
      </main>

      <ContextMenuHost />
      <PromptDialogHost />
      <StatusMessage>
        {active && snapshots[active] && (
          <WorkspaceStatusBar path={active} repo={snapshots[active]} />
        )}
      </StatusMessage>
    </RepositoryDropOverlay>
  )
}
