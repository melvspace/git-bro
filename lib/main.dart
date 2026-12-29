import 'dart:io';

import 'package:file_selector/file_selector.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:path/path.dart' as p;

import 'preferences.dart';
import 'repository.dart';
import 'scale.dart';
import 'style.dart';
import 'workspace.dart';

Future<void> main(List<String> args) async {
  WidgetsFlutterBinding.ensureInitialized();
  final preferences = await Preferences.load();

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
    builder: (_, child) => ScaledDesktop(child: child!),
    debugShowCheckedModeBanner: false,
    routerConfig: router,
    theme: ThemeData(
      brightness: Brightness.dark,
      scaffoldBackgroundColor: base,
      colorScheme: const ColorScheme.dark(
        primary: accent,
        onPrimary: base,
        surface: panel,
        onSurface: ink,
        surfaceContainerHigh: raised,
        outlineVariant: edge,
      ),
      dividerColor: edge,
      dividerTheme: const DividerThemeData(color: edge),
      visualDensity: VisualDensity.compact,
      textTheme: const TextTheme(bodyMedium: TextStyle(fontSize: 13)),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: ink,
          textStyle: const TextStyle(fontSize: 13),
        ),
      ),
      inputDecorationTheme: const InputDecorationTheme(
        filled: true,
        fillColor: base,
        isDense: true,
        border: OutlineInputBorder(),
      ),
    ),
  );
}

class Desktop extends ConsumerStatefulWidget {
  const Desktop({super.key, this.path, this.initial});

  final String? path, initial;

  @override
  ConsumerState<Desktop> createState() => _DesktopState();
}

class _DesktopState extends ConsumerState<Desktop> {
  final tabs = <String>[];
  late final preferences = ref.read(preferencesProvider);
  List<String> recent = [];
  bool busy = false;

  @override
  void initState() {
    super.initState();
    recent = preferences.strings('recent');

    if (widget.initial != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) open(widget.initial);
      });
    }
  }

  void select(String? path) {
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
          .trimRight();

      if (!mounted) return;

      setState(() {
        if (!tabs.contains(root)) tabs.add(root);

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
    setState(() => tabs.remove(path));

    if (widget.path == path) select(tabs.lastOrNull);
  }

  @override
  Widget build(BuildContext context) {
    final path = widget.path;
    final modifier = Platform.isMacOS;

    return CallbackShortcuts(
      bindings: {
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
        body: Focus(
          autofocus: true,
          child: Column(
            children: [
              SizedBox(
                height: 42,
                child: Row(
                  children: [
                    TextButton.icon(
                      onPressed: () => select(null),
                      icon: const Icon(
                        Icons.account_tree_rounded,
                        color: accent,
                      ),
                      label: const Text(
                        'Git Bro',
                        style: TextStyle(fontWeight: FontWeight.bold),
                      ),
                    ),
                    vertical,
                    Expanded(
                      child: ListView(
                        scrollDirection: Axis.horizontal,
                        children: [
                          for (final tab in tabs)
                            Tooltip(
                              message: tab,
                              child: InkWell(
                                onTap: () => select(tab),
                                child: Container(
                                  width: 172,
                                  padding: const EdgeInsets.only(left: 14),
                                  decoration: BoxDecoration(
                                    color: path == tab ? raised : panel,
                                    border: Border(
                                      top: BorderSide(
                                        color: path == tab ? accent : panel,
                                        width: 2,
                                      ),
                                    ),
                                  ),
                                  child: Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          p.basename(tab),
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ),
                                      IconButton(
                                        tooltip: 'Close tab',
                                        onPressed: () => close(tab),
                                        icon: const Icon(Icons.close, size: 15),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          IconButton(
                            tooltip: 'New tab',
                            onPressed: () => select(null),
                            icon: const Icon(Icons.add, size: 19),
                          ),
                        ],
                      ),
                    ),
                    const ScaleMenu(),
                    action('Open', Icons.folder_open, open),
                    action('Clone', Icons.download_outlined, clone),
                    const SizedBox(width: 8),
                  ],
                ),
              ),
              if (busy)
                const LinearProgressIndicator(minHeight: 2)
              else
                divider,
              Expanded(
                child: IndexedStack(
                  index: path == null ? 0 : tabs.indexOf(path) + 1,
                  children: [
                    home(),
                    for (final tab in tabs)
                      Workspace(
                        key: ValueKey(tab),
                        path: tab,
                        active: path == tab,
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
                Icon(Icons.account_tree_rounded, size: 42, color: accent),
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
                  icon: const Icon(Icons.folder_open),
                  label: const Text('Open repository'),
                ),
                OutlinedButton.icon(
                  onPressed: clone,
                  icon: const Icon(Icons.download),
                  label: const Text('Clone repository'),
                ),
              ],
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
                leading: const Icon(Icons.folder_outlined, color: muted),
                title: Text(p.basename(path)),
                subtitle: Text(path, overflow: TextOverflow.ellipsis),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => open(path),
              ),
          ],
        ),
      ),
    ),
  );
}
