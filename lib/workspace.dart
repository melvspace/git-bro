import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'changes.dart';
import 'diff.dart';
import 'history.dart';
import 'panels.dart';
import 'preferences.dart';
import 'refs.dart';
import 'repository.dart';
import 'revision_drag.dart';
import 'revisions.dart';
import 'style.dart';

class Workspace extends ConsumerStatefulWidget {
  const Workspace({super.key, required this.path, required this.active});

  final String path;
  final bool active;

  @override
  ConsumerState<Workspace> createState() => _WorkspaceState();
}

class _WorkspaceState extends ConsumerState<Workspace> {
  final history = GlobalKey<HistoryState>();
  final search = FocusNode();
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

  Future<void> menu(String title, Map<String, VoidCallback> actions) async {
    final choice = await showDialog<String>(
      context: context,
      builder: (context) => SimpleDialog(
        title: Text(title),
        children: [
          for (final name in actions.keys)
            SimpleDialogOption(
              onPressed: () => Navigator.pop(context, name),
              child: Text(name),
            ),
        ],
      ),
    );

    if (mounted) actions[choice]?.call();
  }

  void refsMenu(Repository repo, String ref) {
    final name = ref.split('/').skip(2).join('/');
    final local = ref.startsWith('refs/heads/');
    final remote = ref.startsWith('refs/remotes/');
    final current = local && repo.branch == name;

    menu(name, {
      if (!current) ...{
        if (local)
          'Switch to branch': () => execute(['switch', '--', name])
        else if (remote)
          'Track remote branch': () => execute(['switch', '--track', ref])
        else
          'Check out detached': () => execute(['switch', '--detach', ref]),
        'Merge into ${repo.branch}': () => execute([
          'merge',
          '--no-edit',
          ref,
        ], confirm: 'Merge $name into ${repo.branch}?'),
        'Rebase ${repo.branch} onto this ref': () => execute([
          'rebase',
          ref,
        ], confirm: 'Replay ${repo.branch} on $name?'),
      },
      'Show history': () => history.currentState?.showRef(ref),
      'Create branch here': () => named('branch', ref),
      if (local)
        'Rename branch': () async {
          final next = await prompt(context, 'Rename $name', field: 'New name');

          if (next != null && mounted) {
            await execute(['branch', '-m', '--', name, next]);
          }
        },
      if (local && !current)
        'Delete merged branch': () =>
            execute(['branch', '-d', '--', name], confirm: 'Delete $name?'),
      if (!local && !remote)
        'Delete local tag': () =>
            execute(['tag', '-d', '--', name], confirm: 'Delete tag $name?'),
    });
  }

  Future<void> drop(Revision source, Revision target) async {
    if (busy) return;

    final actions = revisionActions(source, target);

    if (actions.isEmpty) return;

    final choice = await chooseRevisionAction(context, actions);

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

  Widget sidebar(Repository repo) => ReferencePanel(
    repo: repo,
    onChanges: () => pick(null),
    onDrop: drop,
    changesSelected: selected == null,
    onMenu: (ref) => refsMenu(repo, ref),
    onRef: (ref) {
      history.currentState?.reveal(ref);
    },
    onStash: (stash) => menu(repo.stashes[stash]!, {
      'View changes': () => view(
        stash,
        git.run([
          'stash',
          'show',
          '--no-ext-diff',
          '-p',
          '-u',
          stash,
        ], preview: true),
      ),
      for (final command in ['apply', 'pop', 'drop'])
        'Stash $command': () =>
            execute(['stash', command, stash], confirm: '$command $stash?'),
    }),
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

  Future<void> moveFiles(List<Change> files) async {
    final conflict = files.first.status == 'U';
    final action = files.first.staged ? 'Unstage' : 'Stage';

    if (conflict || files.length > 100) {
      final answer = await prompt(
        context,
        conflict ? 'Mark conflict resolved?' : '$action ${files.length} files?',
        description: conflict ? files.first.path : widget.path,
        confirm: conflict ? 'Stage resolution' : action,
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
              Icons.play_arrow,
              () => execute([operation, '--continue']),
            ),
            action(
              'Abort',
              Icons.cancel_outlined,
              () => execute([
                operation,
                '--abort',
              ], confirm: 'Abort $operation and discard conflict resolutions?'),
            ),
          ],
        ),
      if (repo.tree.hasConflicts)
        const ListTile(
          leading: Icon(Icons.warning_outlined, color: accent),
          title: Text('Unresolved conflicts'),
          subtitle: Text('Resolve files, then stage each resolution.'),
        ),
      Expanded(
        child: ChangePanes(
          tree: repo.tree,
          initialRatio: (prefs.integer('stageSplit') ?? 55) / 100,
          onResize: (value) => prefs.save('stageSplit', (value * 100).round()),
          onMove: moveFiles,
          onView: (change) =>
              view(change.path, git.diff(change), change: change),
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
                  icon: const Icon(Icons.check, size: 16),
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
                  'Pull',
                  LucideIcons.arrowDown,
                  repo.upstream == null
                      ? null
                      : () => execute(['pull', '--ff-only']),
                ),
                tool(
                  'Push',
                  LucideIcons.arrowUp,
                  repo.remotes.isEmpty || repo.currentRef == null
                      ? null
                      : () => execute(
                          [
                            'push',
                            if (repo.upstream == null) ...[
                              '-u',
                              'origin',
                              'HEAD',
                            ],
                          ],
                          confirm:
                              'Push ${repo.branch} to ${repo.upstream ?? 'origin'}?',
                        ),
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
            action('Retry', Icons.refresh, refresh),
          ],
        ),
      );
    }

    if (repo == null) return const Center(child: CircularProgressIndicator());

    return CallbackShortcuts(
      bindings: {
        const SingleActivator(LogicalKeyboardKey.f5): refresh,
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
                  references: sidebar(repo),
                  details: details(repo),
                  graph: History(
                    key: history,
                    repo: repo,
                    selected: selected?.id,
                    onSelect: pick,
                    onDrop: drop,
                    onRefMenu: (ref) => refsMenu(repo, ref),
                    search: search,
                    onMenu: (commit) => menu(commit.subject, {
                      'Copy commit hash': () =>
                          Clipboard.setData(ClipboardData(text: commit.id)),
                      'Create branch here': () => named('branch', commit.id),
                      'Tag commit': () => named('tag', commit.id),
                    }),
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
                        style: const TextStyle(color: muted, fontSize: 11),
                      ),
                    ),
                    Flexible(
                      child: Text(
                        repo.upstream ?? repo.branch,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(color: muted, fontSize: 11),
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

List<String> showArgs(String id) => [
  'show',
  '--format=',
  '--no-ext-diff',
  '--no-textconv',
  '--no-renames',
  '--diff-merges=first-parent',
  id,
];

final detailsProvider = FutureProvider.autoDispose
    .family<List<String>, (String, String)>((ref, key) {
      final (path, id) = key;
      final git = Git(path);

      return Future.wait([
        git.run(['show', '-s', '--format=%B', id]),
        git.run([...showArgs(id), '--name-only', '-z']),
      ]);
    });

class CommitDetails extends ConsumerWidget {
  const CommitDetails({
    super.key,
    required this.commit,
    required this.git,
    required this.onClose,
    required this.view,
  });

  final Commit commit;
  final Git git;
  final VoidCallback onClose;
  final void Function(String, Future<String>) view;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(detailsProvider((git.root, commit.id)));
    final files =
        state.value?.last.split('\x00').where((s) => s.isNotEmpty).toList() ??
        [];

    return CustomScrollView(
      slivers: [
        SliverToBoxAdapter(
          child: ListTile(
            title: SelectableText(
              commit.id.substring(0, 12),
              style: mono.copyWith(color: blue),
            ),
            subtitle: Text('${commit.author}  ·  ${commit.date}'),
            trailing: IconButton(
              tooltip: 'Working tree',
              onPressed: onClose,
              icon: const Icon(Icons.close, size: 17),
            ),
          ),
        ),
        if (state.hasError)
          SliverToBoxAdapter(child: Text('${state.error}'))
        else if (state.isLoading)
          const SliverToBoxAdapter(child: LinearProgressIndicator())
        else ...[
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: SelectableText(state.requireValue.first.trim()),
            ),
          ),
          SliverToBoxAdapter(child: label('Changed files  ${files.length}')),
          SliverList.builder(
            itemCount: files.length,
            itemBuilder: (_, index) {
              final path = files[index];

              return item(
                title: path,
                icon: Icons.description_outlined,
                onTap: () => view(
                  path,
                  git.run([...showArgs(commit.id), '--', path], preview: true),
                ),
              );
            },
          ),
        ],
      ],
    );
  }
}
