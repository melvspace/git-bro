# <img src="assets/icon.svg" width="36" height="36" alt=""> Git Bro

Git Bro is a desktop Git client that puts the commit graph, branches, and staging area in one window. Double-click a branch to switch to it. If another worktree already has that branch checked out, Git Bro opens it in a tab.

[![Git Bro showing the Field Notes sample repository, its branch graph, and separate unstaged and staged files](assets/workspace.png)](assets/workspace.png)

## Run from source

Install [Git](https://git-scm.com/downloads/) 2.36 or newer on your `PATH` and [Flutter](https://docs.flutter.dev/install) 3.47 or newer. The [CI workflow](.github/workflows/ci.yml) uses Flutter 3.47.9 with Dart 3.13.7.

Set up Flutter for your platform, then run these commands from the repository root.

```sh
flutter doctor -v
flutter pub get --enforce-lockfile
```

| Desktop setup | Run | Build a release |
| --- | --- | --- |
| [Linux](https://docs.flutter.dev/platform-integration/linux/setup) | `flutter run -d linux` | `flutter build linux --release` |
| [macOS](https://docs.flutter.dev/platform-integration/macos/setup) | `flutter run -d macos` | `flutter build macos --release` |
| [Windows](https://docs.flutter.dev/platform-integration/windows/setup) | `flutter run -d windows` | `flutter build windows --release` |

Choose **Open**, drag a repository folder into the window, or use **Clone** with an empty destination folder.

Git Bro uses your local Git configuration. Configure your Git identity before committing and set up an SSH agent or credential helper for private remotes. Git terminal prompts are disabled.

## Working with a repository

- **Explore history.** Search by commit hash, author, message, or ref. Click a commit to inspect its files and open a unified or side-by-side diff.
- **Compare and integrate.** Drag a branch onto another branch to see the available actions, including compare, merge, squash, and rebase. Drag a non-merge commit onto a local branch to cherry-pick it.
- **Prepare a commit.** Drag files between **Unstaged** and **Staged**. Open a modified text file to stage or unstage individual lines or entire hunks.
- **Resolve conflicts.** Choose the current changes, incoming changes, or both for each block. Review the result before saving and staging it.
- **Move between projects.** Open repositories and worktrees in separate tabs. Git Bro remembers the tab order, active tab, expanded ref folders, panel sizes, and UI scale.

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

You can also hold Ctrl and scroll to zoom. The saved scale sets the initial window size on the next launch.

## Current limitations

- Pull uses fast-forward only. For diverged branches, fetch first and choose how to integrate the changes.
- Git Bro opens existing worktrees. Create or remove them with [`git worktree`](https://git-scm.com/docs/git-worktree).
- Diff previews are limited to 4 MiB. The conflict editor handles regular UTF-8 files up to 1 MiB with standard conflict markers. Resolve binary files and nested conflicts in an external tool.

## Development

The app uses Flutter, Riverpod, and go_router. The [headless package](packages/headless) contains the shared desktop interactions, widgets, and theme.

Run the analyzer and both test suites from the repository root.

```sh
flutter analyze --no-pub
flutter test --no-pub
flutter test --no-pub packages/headless/test
```

The [desktop integration tests](integration_test/desktop_test.dart) create temporary local Git repositories for branch switching, worktree navigation, staging, and merge resolution. On Linux, run them from the repository root with a display available.

```sh
flutter test --no-pub -d linux integration_test/desktop_test.dart
```

## License

[MIT](LICENSE) © 2026 melvspace
