# <img src="apps/web/public/icon.svg" width="36" height="36" alt=""> GIT3

GIT3 is a desktop Git client built with **Electron**, **React**, **TypeScript**, and **Effect**. It puts the commit graph, branches, worktrees, inline diff and conflict editor, and staging area in one fast dark-mode window. Double-click a branch to switch to it; if another worktree already has that branch checked out, GIT3 jumps straight to it in a tab.

> The previous Flutter implementation is preserved under [`legacy/`](legacy/).

## Architecture

Inspired by T3 Code's monorepo architecture:

- **`apps/desktop`**: Electron shell (`BrowserWindow`, secure `contextBridge` preload IPC, native folder picker, OS drag-and-drop path resolution, saved UI scale window sizing, local server lifecycle)
- **`apps/web`**: React 19 + Vite + Tailwind CSS v4 + Base UI + Lucide + TanStack Virtual SPA
- **`apps/server`**: Local Node.js HTTP RPC backend built with **Effect** Services & Layers (`GitProcessService`, `RepositoryService`, `ConflictService`, `PreferencesService`, `FilesystemService`)
- **`packages/contracts`**: Shared Effect `Schema` contracts, typed domain errors, and pure Git domain logic (`Patch`, `ConflictDocument`, `GraphLayout`, `RefTree`, `RevisionActions`)

## Run from source

Install [Git](https://git-scm.com/downloads/) 2.36+, Node.js 22+, and pnpm 10+.

```sh
pnpm install
pnpm build
pnpm start
```

For hot-reloading development with Electron + Vite:

```sh
pnpm dev:desktop
```

Run typechecks and all tests across the workspace:

```sh
pnpm typecheck
pnpm test
```

## Working with a repository

- **Explore history.** Virtualized commit graph with smooth swimlanes, author initials, inline ref badges, horizontal lane scrolling & fit-all toggle, and live search by commit hash, author, message, or ref.
- **Inspect inline.** Click any changed file, commit file, stash, or conflict to inspect diffs and resolve merge conflicts directly in the central pane. Press `Esc` or click **Graph** to return to the commit graph.
- **Compare and integrate.** Drag a branch onto another branch or commit to compare, merge, squash, rebase, push, or cherry-pick. Drop a local branch onto a remote folder to publish it.
- **Prepare a commit.** Drag files between **Unstaged** and **Staged**, multi-select with Shift/Ctrl-Click, or stage/unstage individual lines and hunks inside the inline diff viewer.
- **Resolve conflicts.** Choose current, incoming, or both for each conflict block, preview the merged result inline, and save atomically with external-change protection.
- **Move between projects.** Open repositories and worktrees in reorderable tabs with persisted session, expanded ref folders, panel sizes, and UI scale.

## Shortcuts

| Action | Linux and Windows | macOS |
| --- | --- | --- |
| Open a repository | Ctrl+O | Cmd+O |
| New tab or close tab | Ctrl+T / Ctrl+W | Cmd+T / Cmd+W |
| Next or previous tab | Ctrl+Tab / Ctrl+Shift+Tab | Ctrl+Tab / Ctrl+Shift+Tab |
| Search history | Ctrl+F | Cmd+F |
| Filter files | Ctrl+P | Cmd+P |
| Zoom in or out | Ctrl+= / Ctrl+- | Cmd+= / Cmd+- |
| Reset zoom | Ctrl+0 | Cmd+0 |
| Refresh | F5 | F5 |
| Close inline diff | Esc | Esc |

## License

[MIT](LICENSE) © 2026 melvspace
