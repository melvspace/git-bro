import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'diff.dart';
import 'history.dart';
import 'repository.dart';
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
  int limit = 500;
  bool busy = false;
  bool amend = false;
  Commit? selected;
  bool showRefs = true;
  bool showDetails = true;

  late final git = Git(widget.path);
  (String, int) get key => (widget.path, limit);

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

  void pick(Commit? commit) {
    setState(() {
      selected = commit;
      showDetails = true;
    });
  }

  Widget sidebar(Repository repo) => ColoredBox(
    color: panel,
    child: ListView(
      children: [
        item(
          title: 'Changes',
          icon: Icons.edit_note,
          active: selected == null,
          color: accent,
          onTap: () => pick(null),
          trailing: Text(
            '${repo.changes.map((c) => c.path).toSet().length}',
            style: mono,
          ),
        ),
        divider,
        for (final (prefix, title, icon) in [
          ('refs/heads/', 'Local branches', Icons.account_tree_outlined),
          ('refs/remotes/', 'Remotes', Icons.cloud_outlined),
          ('refs/tags/', 'Tags', Icons.sell_outlined),
        ]) ...[
          label(title),
          for (final ref in repo.refs.keys.where((s) => s.startsWith(prefix)))
            item(
              title: ref.substring(prefix.length),
              icon: icon,
              color: ref == 'refs/heads/${repo.branch}' ? green : muted,
              active: ref == 'refs/heads/${repo.branch}',
              onTap: () {
                if (history.currentState?.reveal(repo.refs[ref]!) != true) {
                  notice(
                    context,
                    'Commit outside loaded history. Load older commits to reveal it.',
                  );
                }
              },
              onMenu: () => refsMenu(repo, ref),
              trailing: IconButton(
                tooltip: 'Ref actions',
                onPressed: () => refsMenu(repo, ref),
                icon: const Icon(Icons.more_horiz, size: 16),
              ),
            ),
        ],
        label('Stashes'),
        for (final stash in repo.stashes.entries)
          item(
            title: stash.value,
            icon: Icons.inventory_2_outlined,
            onTap: () => menu(stash.value, {
              'View changes': () => view(
                stash.key,
                git.run(['stash', 'show', '-p', '-u', stash.key]),
              ),
              for (final command in ['apply', 'pop', 'drop'])
                'Stash $command': () => execute([
                  'stash',
                  command,
                  stash.key,
                ], confirm: '$command ${stash.key}?'),
            }),
          ),
      ],
    ),
  );

  Future<void> view(
    String path,
    Future<String> output, {
    bool partial = false,
  }) async {
    try {
      final diff = await output;

      if (!mounted) return;

      final lines = await showDialog<Set<int>>(
        context: context,
        builder: (_) => DiffView(path: path, diff: diff, partial: partial),
      );

      if (lines != null && mounted) {
        await perform(() => git.applyLines(diff, lines));
      }
    } catch (error) {
      if (mounted) notice(context, error);
    }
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
      Expanded(
        child: ListView(
          children: [
            if (repo.changes.any((c) => c.status == 'U'))
              const ListTile(
                leading: Icon(Icons.warning_outlined, color: accent),
                title: Text('Unresolved conflicts'),
                subtitle: Text(
                  'Resolve files in your editor, then stage each resolution.',
                ),
              ),
            if (repo.changes.isEmpty)
              const ListTile(
                leading: Icon(Icons.check_circle_outline, color: green),
                title: Text('Working tree clean'),
              ),
            for (final staged in [false, true]) ...[
              Row(
                children: [
                  label(staged ? 'Staged' : 'Unstaged'),
                  const Spacer(),
                  if (!repo.changes.any((c) => c.status == 'U') &&
                      repo.changes.any((c) => c.staged == staged))
                    TextButton(
                      onPressed: () => execute(
                        staged ? ['reset', '-q', '--', '.'] : ['add', '-A'],
                      ),
                      child: Text(staged ? 'Unstage all' : 'Stage all'),
                    ),
                ],
              ),
              for (final change in repo.changes.where(
                (c) => c.staged == staged,
              ))
                item(
                  title: change.path,
                  icon: Icons.description_outlined,
                  onTap: () => view(
                    change.path,
                    git.diff(change),
                    partial: !staged && change.status == 'M',
                  ),
                  trailing: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        change.status,
                        style: mono.copyWith(
                          color: change.status == 'D' ? accent : green,
                        ),
                      ),
                      IconButton(
                        tooltip: staged ? 'Unstage file' : 'Stage file',
                        onPressed: () async {
                          if (change.status == 'U') {
                            final answer = await prompt(
                              context,
                              'Mark conflict resolved?',
                              description: change.path,
                              confirm: 'Stage resolution',
                            );

                            if (answer == null || !mounted) return;
                          }

                          await perform(() => git.stage(change));
                        },
                        icon: Icon(staged ? Icons.remove : Icons.add, size: 17),
                      ),
                    ],
                  ),
                ),
            ],
          ],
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

  Widget toolbar(Repository repo) => SizedBox(
    height: 46,
    child: ListView(
      scrollDirection: Axis.horizontal,
      children: [
        IconButton(
          tooltip: 'Toggle references',
          onPressed: () => setState(() => showRefs = !showRefs),
          icon: const Icon(Icons.view_sidebar_outlined, size: 19),
        ),
        Center(
          child: Text(
            repo.branch,
            style: const TextStyle(color: green, fontWeight: FontWeight.w600),
          ),
        ),
        const SizedBox(width: 14),
        vertical,
        action('Fetch', Icons.sync, () => execute(['fetch', '--all'])),
        action('Pull', Icons.south, () => execute(['pull', '--ff-only'])),
        action(
          'Push',
          Icons.north,
          () => execute([
            'push',
            if (repo.upstream == null) ...['-u', 'origin', 'HEAD'],
          ], confirm: 'Push ${repo.branch} to ${repo.upstream ?? 'origin'}?'),
        ),
        vertical,
        action('Branch', Icons.account_tree_outlined, () => named('branch')),
        action('Tag', Icons.sell_outlined, () => named('tag')),
        action('Stash', Icons.inventory_2_outlined, () async {
          final text = await prompt(
            context,
            'Stash changes including untracked files',
            field: 'Description',
            confirm: 'Stash',
          );

          if (text != null && mounted) {
            await execute(['stash', 'push', '-u', '-m', text]);
          }
        }),
        vertical,
        action('Changes', Icons.edit_note, () => pick(null)),
        IconButton(
          tooltip: 'Refresh (F5)',
          onPressed: refresh,
          icon: const Icon(Icons.refresh, size: 18),
        ),
        IconButton(
          tooltip: 'Toggle details',
          onPressed: () => setState(() => showDetails = !showDetails),
          icon: const Icon(Icons.vertical_split_outlined, size: 18),
        ),
      ],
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
        ): search.requestFocus,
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
                child: LayoutBuilder(
                  builder: (_, box) {
                    final narrow = box.maxWidth < 680;

                    return Row(
                      children: [
                        if (showRefs && box.maxWidth >= 900) ...[
                          SizedBox(width: 210, child: sidebar(repo)),
                          vertical,
                        ],
                        Expanded(
                          child: Offstage(
                            offstage: narrow && showDetails,
                            child: History(
                              key: history,
                              repo: repo,
                              selected: selected?.id,
                              onSelect: pick,
                              search: search,
                              onMore: repo.commits.length < limit
                                  ? null
                                  : () => setState(() => limit += 500),
                              onMenu: (commit) => menu(commit.subject, {
                                'Copy commit hash': () => Clipboard.setData(
                                  ClipboardData(text: commit.id),
                                ),
                                'Create branch here': () =>
                                    named('branch', commit.id),
                                'Tag commit': () => named('tag', commit.id),
                              }),
                            ),
                          ),
                        ),
                        if (showDetails) ...[
                          vertical,
                          SizedBox(
                            width: narrow
                                ? box.maxWidth - 1
                                : (box.maxWidth * 0.30).clamp(310, 520),
                            child: ColoredBox(
                              color: panel,
                              child: selected == null
                                  ? changes(repo)
                                  : CommitDetails(
                                      key: ValueKey(selected!.id),
                                      commit: selected!,
                                      git: git,
                                      onClose: () => pick(null),
                                      view: view,
                                    ),
                            ),
                          ),
                        ],
                      ],
                    );
                  },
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
                    Text(
                      '${repo.commits.length} commits loaded',
                      style: const TextStyle(color: muted, fontSize: 11),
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
                onTap: () =>
                    view(path, git.run([...showArgs(commit.id), '--', path])),
              );
            },
          ),
        ],
      ],
    );
  }
}
