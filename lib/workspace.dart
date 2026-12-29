import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'changes.dart';
import 'conflict.dart';
import 'conflict_view.dart';
import 'details.dart';
import 'diff.dart';
import 'git_menus.dart';
import 'history.dart';
import 'panels.dart';
import 'preferences.dart';
import 'push.dart';
import 'refs.dart';
import 'repository.dart';
import 'revision_drag.dart';
import 'revisions.dart';
import 'worktree.dart';

class Workspace extends ConsumerStatefulWidget {
  const Workspace({
    super.key,
    required this.path,
    required this.active,
    this.onOpenWorktree,
  });

  final Future<void> Function(Worktree)? onOpenWorktree;

  final String path;
  final bool active;

  @override
  ConsumerState<Workspace> createState() => _WorkspaceState();
}

class _WorkspaceState extends ConsumerState<Workspace> {
  final history = GlobalKey<HistoryState>();
  final search = FocusNode();
  final fileSearch = FocusNode();
  final message = TextEditingController();
  late final AppLifecycleListener lifecycle;
  bool busy = false;
  bool amend = false;
  Commit? selected;
  bool showRefs = true;
  bool overlay = false;
  late final prefs = ref.read(preferencesProvider);
  bool showDetails = true;

  late final git = Git(widget.path);
  (String, int) get key => (widget.path, 500);

  @override
  void initState() {
    super.initState();
    lifecycle = AppLifecycleListener(onResume: refresh);
  }

  @override
  void didUpdateWidget(Workspace oldWidget) {
    super.didUpdateWidget(oldWidget);

    if (widget.active && !oldWidget.active) {
      WidgetsBinding.instance.addPostFrameCallback((_) => refresh());
    }
  }

  @override
  void dispose() {
    lifecycle.dispose();
    search.dispose();
    fileSearch.dispose();
    message.dispose();
    super.dispose();
  }

  void refresh() {
    if (mounted && widget.active && !busy) {
      ref.invalidate(repositoryProvider(key));
    }
  }

  Future<void> perform(Future<void> Function() task) async {
    if (busy) return;

    setState(() => busy = true);

    try {
      await task();
    } catch (error) {
      if (mounted) notice(context, error);
    } finally {
      if (mounted) {
        setState(() => busy = false);
        refresh();
      }
    }
  }

  Future<void> execute(
    List<String> args, {
    String? confirm,
    bool reset = false,
  }) async {
    if (confirm != null) {
      final result = await prompt(
        context,
        confirm,
        description: 'git ${args.join(' ')}',
      );

      if (result == null || !mounted) return;
    }

    await perform(() async {
      final output = await git.run(args);

      if (!mounted) return;

      if (reset) {
        message.clear();
        amend = false;
      }

      selected = null;
      notice(
        context,
        output.trim().isEmpty
            ? 'Git ${args.first} completed'
            : output.trim().split('\n').first,
      );
    });
  }

  Future<void> named(String kind, [String? id]) async {
    final name = await prompt(
      context,
      'New $kind',
      field: 'Name',
      confirm: 'Create',
    );

    if (name == null || !mounted) return;

    await execute([
      if (kind == 'branch') ...['switch', '-c'] else ...['tag', '--'],
      name,
      ?id,
    ]);
  }

  Future<void> navigateWorktree(Worktree tree) async {
    if (tree.path == widget.path) {
      pick(null);

      return;
    }

    if (tree.prunable || !await Directory(tree.path).exists()) {
      if (mounted) notice(context, 'Worktree is unavailable at ${tree.path}');

      return;
    }

    if (mounted) await widget.onOpenWorktree?.call(tree);
  }

  Future<void> activateBranch(Repository repo, String ref) async {
    if (busy) return;

    var localRef = ref;

    if (ref.startsWith('refs/remotes/')) {
      final tracked = repo.trackingBranches(ref);

      if (tracked.isEmpty) {
        final remote = repo.remotes
            .where((name) => ref.startsWith('refs/remotes/$name/'))
            .firstOrNull;

        if (remote == null) {
          notice(context, 'This remote is no longer configured.');

          return;
        }

        final suggested = ref.substring('refs/remotes/$remote/'.length);
        final name = await prompt(
          context,
          'Track $remote/$suggested',
          field: 'Local branch name',
          initialValue: suggested,
          confirm: 'Create and switch',
        );

        if (name != null && mounted) {
          await execute(['switch', '--track', '-c', name, ref]);
        }

        return;
      }

      if (tracked.length == 1) {
        localRef = tracked.first;
      } else {
        final chosen = await showDialog<String>(
          context: context,
          builder: (context) => AlertDialog(
            title: const Text('Choose a tracking branch'),
            scrollable: true,
            content: SizedBox(
              width: 360,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  for (final branch in tracked)
                    item(
                      title: branch.substring('refs/heads/'.length),
                      icon: LucideIcons.gitBranch,
                      onTap: () => Navigator.pop(context, branch),
                    ),
                ],
              ),
            ),
          ),
        );

        if (chosen == null || !mounted) return;

        localRef = chosen;
      }
    }

    await perform(() async {
      final owner = await git.switchOrLocate(localRef);

      if (!mounted) return;

      if (owner != null) {
        await navigateWorktree(owner);

        return;
      }

      pick(null);
      amend = false;
      notice(
        context,
        'Switched to ${localRef.substring('refs/heads/'.length)}',
      );
    });
  }

  Future<void> push(Revision source, [String? remote]) async {
    final plan = await showDialog<BranchPush>(
      context: context,
      builder: (_) => PushDialog(source: source, remote: remote),
    );

    if (plan == null || !mounted) return;

    await perform(() async {
      await plan.run();

      if (mounted) notice(context, 'Pushed to ${plan.remote}/${plan.branch}');
    });
  }

  Future<void> drop(Revision source, Revision target, Offset position) async {
    if (busy) return;

    final actions = revisionActions(source, target);

    if (actions.isEmpty) return;

    final choice = await chooseRevisionAction(context, actions, position);

    if (choice == null || !mounted) return;

    await runAction(choice);
  }

  Future<void> runAction(RevisionAction action) async {
    if (action.kind == RevisionOperation.compare) {
      await showDialog<void>(
        context: context,
        builder: (_) => Comparison(action: action, onView: view),
      );

      return;
    }

    if (action.switches) {
      final owner = action.source.repo.checkoutFor(
        'refs/heads/${action.checkout}',
      );

      if (owner != null) {
        final open = await prompt(
          context,
          'Open the ${owner.label} worktree?',
          description:
              'This branch is checked out at ${owner.path}. Open it to review and run the operation there.',
          confirm: 'Open worktree',
        );

        if (open != null && mounted) await navigateWorktree(owner);

        return;
      }
    }

    final confirmed = await prompt(
      context,
      '${action.title}?',
      description: [
        if (action.switches) 'This will check out ${action.checkout} first.',
        action.description,
        '',
        'git ${action.command.join(' ')}',
      ].join('\n'),
      confirm: action.title.split(' ').first,
    );

    if (!mounted || confirmed == null) return;

    await perform(() async {
      try {
        await action.run();

        if (mounted) notice(context, '${action.title} completed');
      } finally {
        selected = null;
        showDetails = true;
      }
    });
  }

  void pick(Commit? commit) {
    setState(() {
      selected = commit;
      overlay = false;
      showDetails = true;
    });
  }

  Widget sidebar(Repository repo, GitMenus menus) => ReferencePanel(
    repo: repo,
    onChanges: () => pick(null),
    onDrop: drop,
    onPublish: push,
    onWorktree: navigateWorktree,
    onBranch: (ref) => activateBranch(repo, ref),
    changesSelected: selected == null,
    onMenu: menus.reference,
    onRef: (ref) => history.currentState?.reveal(ref),
    onStash: menus.stash,
  );

  Future<void> view(
    String path,
    Future<String> output, {
    Change? change,
  }) async {
    try {
      final diff = await output;

      if (!mounted) return;

      final lines = await showDialog<Set<int>>(
        context: context,
        builder: (_) => DiffView(path: path, diff: diff, change: change),
      );

      if (lines == null || !mounted || change == null) return;

      if (lines.isEmpty) {
        await moveFiles([change]);
      } else {
        await perform(() => git.applyLines(diff, lines, change: change));
      }
    } catch (error) {
      if (mounted) notice(context, error);
    }
  }

  Future<void> resolve(Change change) async {
    try {
      final file = await ConflictFile.read(git, change);

      if (!mounted) return;

      if (file == null) {
        final answer = await prompt(
          context,
          'Stage the current resolution?',
          description:
              'No editable text conflict was found in ${change.path}. Check the file or deletion in your editor before staging.',
          confirm: 'Stage resolution',
        );

        if (answer != null && mounted) await perform(() => git.stage(change));

        return;
      }

      final choices = await showDialog<List<Resolution>>(
        context: context,
        barrierDismissible: false,
        builder: (_) =>
            ConflictView(path: change.path, document: file.document),
      );

      if (choices != null && mounted) await perform(() => file.save(choices));
    } catch (error) {
      if (mounted) notice(context, error);
    }
  }

  Future<void> moveFiles(List<Change> files) async {
    if (files.first.status == 'U') return resolve(files.first);

    final action = files.first.staged ? 'Unstage' : 'Stage';

    if (files.length > 100) {
      final answer = await prompt(
        context,
        '$action ${files.length} files?',
        description: widget.path,
        confirm: action,
      );

      if (answer == null || !mounted) return;
    }

    await perform(() => git.stageFiles(files));
  }

  Widget changes(Repository repo) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      if (repo.operation case final operation?)
        Wrap(
          children: [
            action(
              'Continue $operation',
              LucideIcons.play,
              repo.tree.hasConflicts
                  ? null
                  : () => execute([operation, '--continue']),
            ),
            action(
              'Abort',
              LucideIcons.circleX,
              () => execute([
                operation,
                '--abort',
              ], confirm: 'Abort $operation and discard conflict resolutions?'),
            ),
          ],
        ),
      if (repo.tree.hasConflicts)
        const ListTile(
          leading: Icon(LucideIcons.triangleAlert, color: accent),
          title: Text('Unresolved conflicts'),
          subtitle: Text('Open a conflicted file to choose its resolution.'),
        ),
      Expanded(
        child: ChangePanes(
          tree: repo.tree,
          focus: fileSearch,
          initialRatio: (prefs.integer('stageSplit') ?? 55) / 100,
          onResize: (value) => prefs.save('stageSplit', (value * 100).round()),
          onMove: moveFiles,
          onView: (change) => change.status == 'U'
              ? resolve(change)
              : view(change.path, git.diff(change), change: change),
        ),
      ),
      divider,
      Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          children: [
            TextField(
              controller: message,
              minLines: 2,
              maxLines: 4,
              decoration: InputDecoration(
                hintText: amend
                    ? 'Leave empty to reuse message'
                    : 'Commit message',
              ),
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Checkbox(
                  value: amend,
                  onChanged: (v) => setState(() => amend = v!),
                ),
                const Text('Amend'),
                const Spacer(),
                FilledButton.icon(
                  onPressed: () {
                    final text = message.text.trim();

                    if (text.isEmpty && !amend) {
                      notice(context, 'Enter a commit message');

                      return;
                    }

                    execute(
                      [
                        'commit',
                        if (amend) '--amend',
                        if (text.isEmpty) '--no-edit' else ...['-m', text],
                      ],
                      confirm: amend ? 'Replace the last commit?' : null,
                      reset: true,
                    );
                  },
                  icon: const Icon(LucideIcons.check, size: 16),
                  label: const Text('Commit'),
                ),
              ],
            ),
          ],
        ),
      ),
    ],
  );

  void toggleRefs() {
    setState(() {
      if (MediaQuery.sizeOf(context).width < WorkspacePanels.compact) {
        overlay = !overlay;
      } else {
        showRefs = !showRefs;
      }
    });
  }

  void focusSearch() {
    setState(() {
      overlay = false;

      if (MediaQuery.sizeOf(context).width < WorkspacePanels.single) {
        showDetails = false;
      }
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) search.requestFocus();
    });
  }

  Future<void> stash() async {
    final text = await prompt(
      context,
      'Stash changes including untracked files',
      field: 'Description',
      confirm: 'Stash',
    );

    if (text != null && mounted) {
      await execute(['stash', 'push', '-u', '-m', text]);
    }
  }

  Widget toolbar(Repository repo) {
    final width = MediaQuery.sizeOf(context).width;
    final compact = width < 910;
    final single = width < WorkspacePanels.single;

    Widget tool(String text, IconData icon, VoidCallback? callback) {
      if (compact) {
        return IconButton(
          tooltip: text,
          onPressed: callback,
          icon: Icon(icon, size: 17),
        );
      }

      return action(text, icon, callback);
    }

    return SizedBox(
      height: 44,
      child: Row(
        children: [
          TapRegion(
            groupId: WorkspacePanels,
            child: IconButton(
              tooltip: 'Toggle references',
              onPressed: toggleRefs,
              icon: const Icon(LucideIcons.panelLeft, size: 17),
            ),
          ),
          if (width > 540)
            Container(
              constraints: BoxConstraints(maxWidth: width * 0.17),
              padding: const EdgeInsets.only(right: 14),
              child: Tooltip(
                message: repo.branch,
                child: Text(
                  repo.branch,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: green,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ),
          vertical,
          Expanded(
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: [
                tool(
                  'Fetch',
                  LucideIcons.cloudDownload,
                  repo.remotes.isEmpty
                      ? null
                      : () => execute(['fetch', '--all']),
                ),
                tool(
                  repo.behind == 0 ? 'Pull' : 'Pull ${repo.behind}',
                  LucideIcons.arrowDown,
                  repo.upstream == null || repo.upstreamGone
                      ? null
                      : () => execute(['pull', '--ff-only']),
                ),
                tool(
                  repo.ahead == 0 ? 'Push' : 'Push ${repo.ahead}',
                  LucideIcons.arrowUp,
                  repo.remotes.isEmpty ||
                          !repo.refs.containsKey(repo.currentRef)
                      ? null
                      : () => push(Revision.ref(repo, repo.currentRef!)),
                ),
                vertical,
                tool(
                  'Branch',
                  LucideIcons.gitBranchPlus,
                  () => named('branch'),
                ),
                tool('Tag', LucideIcons.tag, () => named('tag')),
                tool(
                  'Stash',
                  LucideIcons.archive,
                  repo.tree.count == 0 ? null : stash,
                ),
              ],
            ),
          ),
          tool('Changes', LucideIcons.fileDiff, () => pick(null)),
          IconButton(
            tooltip: 'Refresh (F5)',
            onPressed: refresh,
            icon: const Icon(LucideIcons.refreshCw, size: 16),
          ),
          IconButton(
            tooltip: single
                ? (showDetails ? 'Show graph' : 'Show details')
                : 'Toggle details',
            onPressed: () => setState(() => showDetails = !showDetails),
            icon: Icon(
              single && showDetails
                  ? LucideIcons.gitGraph
                  : LucideIcons.panelRight,
              size: 17,
            ),
          ),
        ],
      ),
    );
  }

  Widget details(Repository repo) => ColoredBox(
    color: panel,
    child: selected != null
        ? CommitDetails(
            key: ValueKey(selected!.id),
            commit: selected!,
            focus: fileSearch,
            git: git,
            onClose: () => pick(null),
            view: view,
          )
        : LayoutBuilder(
            builder: (_, box) {
              final minHeight = repo.tree.hasConflicts ? 451.0 : 338.0;

              if (box.maxHeight >= minHeight) return changes(repo);

              return SingleChildScrollView(
                child: SizedBox(height: minHeight, child: changes(repo)),
              );
            },
          ),
  );

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(repositoryProvider(key));
    final repo = state.value;

    if (state.hasError) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SelectableText('${state.error}'),
            action('Retry', LucideIcons.refreshCw, refresh),
          ],
        ),
      );
    }

    if (repo == null) return const Center(child: CircularProgressIndicator());

    final menus = GitMenus(
      context: context,
      repo: repo,
      execute: execute,
      runAction: runAction,
      named: named,
      push: push,
      history: (ref) => history.currentState?.showRef(ref),
      activateBranch: (ref) => activateBranch(repo, ref),
      view: view,
    );

    return CallbackShortcuts(
      bindings: {
        const SingleActivator(LogicalKeyboardKey.f5): refresh,
        SingleActivator(
          LogicalKeyboardKey.keyP,
          meta: Platform.isMacOS,
          control: !Platform.isMacOS,
        ): () {
          setState(() {
            overlay = false;
            showDetails = true;
          });
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (mounted) fileSearch.requestFocus();
          });
        },
        SingleActivator(
          LogicalKeyboardKey.keyF,
          meta: Platform.isMacOS,
          control: !Platform.isMacOS,
        ): focusSearch,
      },
      child: Focus(
        autofocus: widget.active,
        child: AbsorbPointer(
          absorbing: busy,
          child: Column(
            children: [
              toolbar(repo),
              if (busy || state.isLoading)
                const LinearProgressIndicator(minHeight: 1)
              else
                divider,
              Expanded(
                child: WorkspacePanels(
                  showRefs: showRefs,
                  showDetails: showDetails,
                  overlay: overlay,
                  dismiss: () => setState(() => overlay = false),
                  references: sidebar(repo, menus),
                  details: details(repo),
                  graph: History(
                    key: history,
                    repo: repo,
                    selected: selected?.id,
                    onSelect: pick,
                    onDrop: drop,
                    onRefMenu: menus.reference,
                    onBranch: (ref) => activateBranch(repo, ref),
                    search: search,
                    onMenu: menus.commit,
                  ),
                ),
              ),
              divider,
              Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 5,
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        widget.path,
                        overflow: TextOverflow.ellipsis,
                        style: captionStyle.copyWith(fontSize: 11),
                      ),
                    ),
                    Expanded(
                      child: Text(
                        repo.upstreamGone
                            ? '${repo.upstream} (gone)'
                            : repo.upstream == null
                            ? repo.branch
                            : '${repo.upstream}   ↑ ${repo.ahead}   ↓ ${repo.behind}',
                        textAlign: TextAlign.right,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: captionStyle.copyWith(fontSize: 11),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
