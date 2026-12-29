import 'dart:io';

import 'package:file_selector/file_selector.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:path/path.dart' as p;
import 'package:window_manager/window_manager.dart';

import 'preferences.dart';
import 'repository.dart';
import 'repository_drop.dart';
import 'scale.dart';
import 'tabs.dart';
import 'workspace.dart';
import 'worktree.dart';

Future<void> main(List<String> args) async {
  WidgetsFlutterBinding.ensureInitialized();
  final preferences = await Preferences.load();

  try {
    await windowManager.ensureInitialized();
    await windowManager.setSize(ScaleController.initialSize(preferences));
  } on PlatformException catch (error) {
    debugPrint('Could not set the initial window size: ${error.code}');
  }

  runApp(
    ProviderScope(
      overrides: [preferencesProvider.overrideWithValue(preferences)],
      child: GitBro(initial: args.firstOrNull),
    ),
  );
}

class GitBro extends StatefulWidget {
  const GitBro({super.key, this.initial});

  final String? initial;

  @override
  State<GitBro> createState() => _GitBroState();
}

class _GitBroState extends State<GitBro> {
  late final router = GoRouter(
    routes: [
      GoRoute(
        path: '/',
        builder: (_, state) => Desktop(
          initial: widget.initial,
          path: state.uri.queryParameters['repo'],
        ),
      ),
    ],
  );

  @override
  void dispose() {
    router.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MaterialApp.router(
    title: 'Git Bro',
    builder: (_, child) => ScaledDesktop(child: DragRegion(child: child!)),
    debugShowCheckedModeBanner: false,
    routerConfig: router,
    theme: graphiteTheme(),
  );
}

class Desktop extends ConsumerStatefulWidget {
  const Desktop({super.key, this.path, this.initial});

  final String? path, initial;

  @override
  ConsumerState<Desktop> createState() => _DesktopState();
}

class _DesktopState extends ConsumerState<Desktop> {
  late final session = TabSession(preferences);
  final workspaces = <String, GlobalKey<WorkspaceState>>{};
  late final preferences = ref.read(preferencesProvider);
  List<String> recent = [];
  bool busy = false;

  @override
  void initState() {
    super.initState();
    recent = preferences.strings('recent');

    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted) return;

      if (widget.initial != null) await open(widget.initial);

      if (mounted &&
          session.active != null &&
          !workspaces.containsKey(session.active)) {
        navigate();
      }
    });
  }

  void select(String? path) {
    session.select(path);
    navigate();
  }

  void navigate() {
    final path = session.active;

    if (path != null) {
      workspaces.putIfAbsent(path, GlobalKey<WorkspaceState>.new);
    }

    context.go(
      path == null
          ? '/'
          : Uri(path: '/', queryParameters: {'repo': path}).toString(),
    );
  }

  Future<void> open([String? directory, String? remote]) async {
    if (busy) return;

    setState(() => busy = true);

    try {
      final path =
          directory ??
          await getDirectoryPath(
            confirmButtonText: remote == null
                ? 'Open'
                : 'Clone into this empty folder',
          );

      if (path == null) return;

      final git = Git(path);

      if (remote != null) {
        await git.run(['clone', '--', remote, '.']);
      }

      final root = (await git.run(['rev-parse', '--show-toplevel']))
          .replaceFirst(RegExp(r'\r?\n$'), '');

      if (!mounted) return;

      setState(() {
        recent = [root, ...recent.where((s) => s != root).take(11)];
      });
      select(root);
      await preferences.save('recent', recent);
    } catch (error) {
      if (mounted) notice(context, error);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> openWorktree(Worktree tree) async {
    if (session.paths.contains(tree.path)) {
      select(tree.path);

      return;
    }

    await open(tree.path);
  }

  Future<void> clone() async {
    final remote = await prompt(
      context,
      'Clone repository',
      field: 'SSH or HTTPS URL',
      description: 'Choose an empty destination folder in the next step.\n',
      confirm: 'Choose folder',
    );

    if (remote != null && mounted) await open(null, remote);
  }

  void close(String path) {
    setState(() {
      session.close(path);
      workspaces.remove(path);
    });

    if (widget.path == path) navigate();
  }

  Map<String, String> tabLabels(WidgetRef ref) {
    final active = widget.path;
    final labels = <String, String>{};

    // One checkout can identify its siblings, even before those tabs load.
    // Read the active snapshot last so its fresher branch names win.
    for (final path in [
      ...workspaces.keys.where((path) => path != active),
      if (active != null && workspaces.containsKey(active)) active,
    ]) {
      final trees = ref.watch(
        repositoryProvider((path, LogRequest.pageSize))
            .select((state) => state.value?.worktrees),
      );

      if (trees == null) continue;

      for (final tree in trees.skip(1)) {
        labels[tree.path] = tree.label;
      }
    }

    return labels;
  }

  @override
  Widget build(BuildContext context) {
    final path = widget.path;
    final tabs = session.paths;
    final modifier = Platform.isMacOS;
    final active = workspaces[path];

    return CallbackShortcuts(
      bindings: {
        if (active != null) ...{
          const SingleActivator(LogicalKeyboardKey.f5): () =>
              active.currentState?.refresh(),
          SingleActivator(
            LogicalKeyboardKey.keyF,
            meta: modifier,
            control: !modifier,
          ): () =>
              active.currentState?.focusSearch(),
          SingleActivator(
            LogicalKeyboardKey.keyP,
            meta: modifier,
            control: !modifier,
          ): () =>
              active.currentState?.focusFiles(),
        },
        const SingleActivator(LogicalKeyboardKey.tab, control: true): () =>
            select(session.adjacent(1)),
        const SingleActivator(
          LogicalKeyboardKey.tab,
          control: true,
          shift: true,
        ): () =>
            select(session.adjacent(-1)),
        SingleActivator(
          LogicalKeyboardKey.keyO,
          meta: modifier,
          control: !modifier,
        ): open,
        SingleActivator(
          LogicalKeyboardKey.keyT,
          meta: modifier,
          control: !modifier,
        ): () =>
            select(null),
        if (path != null)
          SingleActivator(
            LogicalKeyboardKey.keyW,
            meta: modifier,
            control: !modifier,
          ): () =>
              close(path),
      },
      child: Scaffold(
        body: RepositoryDrop(
          open: open,
          child: FocusScope(
            autofocus: true,
            child: Column(
              children: [
                SizedBox(
                  height: 42,
                  child: Row(
                    children: [
                      TextButton.icon(
                        onPressed: () => select(null),
                        icon: const _AppMark(size: 19),
                        label: const Text(
                          'Git Bro',
                          style: TextStyle(fontWeight: FontWeight.bold),
                        ),
                      ),
                      vertical,
                      Expanded(
                        child: Consumer(
                          builder: (_, ref, _) => RepositoryTabs(
                            paths: List.of(tabs),
                            labels: tabLabels(ref),
                            active: path,
                            onSelect: select,
                            onClose: close,
                            onMove: (from, to) =>
                                setState(() => session.move(from, to)),
                          ),
                        ),
                      ),
                      IconButton(
                        tooltip: 'New tab',
                        onPressed: () => select(null),
                        icon: const Icon(LucideIcons.plus, size: 18),
                      ),
                      const ScaleMenu(),
                      if (MediaQuery.sizeOf(context).width > 650) ...[
                        action(
                          'Open',
                          LucideIcons.folderOpen,
                          open,
                        ),
                        action(
                          'Clone',
                          LucideIcons.download,
                          clone,
                        ),
                      ],
                      const SizedBox(width: 8),
                    ],
                  ),
                ),
                if (busy)
                  const LinearProgressIndicator(minHeight: 2)
                else
                  divider,
                Expanded(
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      if (path == null || !workspaces.containsKey(path)) home(),
                      for (final tab in workspaces.keys)
                        Offstage(
                          key: ValueKey(tab),
                          offstage: tab != path,
                          child: TickerMode(
                            enabled: path == tab,
                            child: ExcludeFocus(
                              excluding: path != tab,
                              child: Workspace(
                                key: workspaces[tab],
                                path: tab,
                                active: path == tab,
                                onOpenWorktree: openWorktree,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget home() => Center(
    child: SingleChildScrollView(
      padding: const EdgeInsets.all(24),
      child: SizedBox(
        width: 540,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Row(
              children: [
                _AppMark(size: 42),
                SizedBox(width: 14),
                Text(
                  'Git Bro',
                  style: TextStyle(
                    fontSize: 34,
                    fontWeight: FontWeight.w700,
                    letterSpacing: -1,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 26),
            Wrap(
              spacing: 12,
              children: [
                FilledButton.icon(
                  onPressed: open,
                  icon: const Icon(LucideIcons.folderOpen),
                  label: const Text('Open repository'),
                ),
                OutlinedButton.icon(
                  onPressed: clone,
                  icon: const Icon(LucideIcons.download),
                  label: const Text('Clone repository'),
                ),
              ],
            ),
            const SizedBox(height: 14),
            const Text(
              'Or drop a repository folder anywhere in this window.',
              style: TextStyle(color: muted),
            ),
            const SizedBox(height: 26),
            divider,
            label('Recent repositories'),
            if (recent.isEmpty)
              const Padding(
                padding: EdgeInsets.all(14),
                child: Text(
                  'Repositories you open will appear here.',
                  style: TextStyle(color: muted),
                ),
              ),
            for (final path in recent)
              ListTile(
                leading: const Icon(LucideIcons.folder, color: muted),
                title: Text(p.basename(path)),
                subtitle: Text(path, overflow: TextOverflow.ellipsis),
                trailing: IconButton(
                  tooltip: 'Remove from recents',
                  onPressed: () {
                    setState(() => recent.remove(path));
                    preferences.save('recent', recent);
                  },
                  icon: const Icon(LucideIcons.x, size: 16),
                ),
                onTap: () => open(path),
              ),
          ],
        ),
      ),
    ),
  );
}

class _AppMark extends StatelessWidget {
  const _AppMark({required this.size});

  final double size;

  @override
  Widget build(BuildContext context) => Image.asset(
    'assets/icon.png',
    width: size,
    height: size,
    filterQuality: FilterQuality.medium,
    excludeFromSemantics: true,
  );
}
