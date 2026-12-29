import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:path/path.dart' as p;

import 'preferences.dart';
import 'worktree.dart';

class TabSession {
  TabSession(this.preferences) {
    final saved = preferences.strings('session');
    paths.addAll(saved.skip(1).where(p.isAbsolute).toSet());

    if (paths.contains(saved.firstOrNull)) active = saved.first;

    final links = preferences.strings('worktreeTabs');

    for (var i = 0; i + 2 < links.length; i += 3) {
      final path = links[i];
      final root = links[i + 1];

      if (paths.contains(path) && p.isAbsolute(root)) {
        _links[path] = (root: root, label: links[i + 2]);
      }
    }

    for (final path in preferences.strings('collapsedTabs')) {
      if (paths.contains(path)) _collapsed[rootOf(path)] = path;
    }

    _group();
  }

  final Preferences preferences;
  final paths = <String>[];
  final _links = <String, ({String root, String label})>{};
  final _collapsed = <String, String>{};
  String? active;

  String rootOf(String path) => _links[path]?.root ?? path;

  Map<String, List<String>> get groups {
    final result = <String, List<String>>{};

    for (final path in paths) {
      final root = rootOf(path);
      final group = result[root] ??= [];

      if (path == root) {
        group.insert(0, path);
      } else {
        group.add(path);
      }
    }

    return result;
  }

  void _group() {
    final ordered = groups;
    paths
      ..clear()
      ..addAll(ordered.values.expand((members) => members));
    _collapsed.removeWhere((root, _) => (ordered[root]?.length ?? 0) < 2);
    _collapsed.updateAll((root, path) {
      final members = ordered[root]!;

      return members.contains(path) ? path : members.first;
    });
  }

  // A single worktree listing describes every sibling, including lazy tabs.
  bool updateWorktrees(List<Worktree> trees) {
    if (trees.isEmpty) return false;

    final root = trees.first.path;
    final updated = Map.of(_links)
      ..removeWhere((path, link) => link.root == root || path == root);

    for (final tree in trees.skip(1)) {
      updated[tree.path] = (root: root, label: tree.label);
    }

    if (mapEquals(updated, _links)) return false;

    _links
      ..clear()
      ..addAll(updated);
    _group();
    save();

    return true;
  }

  String? collapsedTab(String root) => _collapsed[root];

  void toggleGroup(String root) {
    if (_collapsed.remove(root) == null) {
      _collapsed[root] = groups[root]!.first;
    }

    save();
  }

  void select(String? path) {
    if (path != null && !paths.contains(path)) {
      paths.add(path);
      _group();
    }

    active = path;
    save();
  }

  void close(String path) {
    final index = paths.indexOf(path);

    if (index < 0) return;

    final siblings = groups[rootOf(path)]!..remove(path);
    paths.removeAt(index);
    _group();

    if (active == path) {
      final next = paths.elementAtOrNull(index);
      active = siblings.contains(next)
          ? next
          : siblings.lastOrNull ?? next ?? paths.lastOrNull;
    }

    save();
  }

  void move(int oldIndex, int newIndex) {
    if (oldIndex == newIndex) return;

    final source = rootOf(paths[oldIndex]);
    final target = rootOf(paths[newIndex]);

    if (source == target) {
      paths.insert(newIndex, paths.removeAt(oldIndex));
      _group();
    } else {
      final ordered = groups;
      final roots = ordered.keys.toList();
      final destination = roots.indexOf(target);
      roots.remove(source);
      roots.insert(destination, source);
      paths
        ..clear()
        ..addAll(roots.expand((root) => ordered[root]!));
    }

    save();
  }

  String? adjacent(int delta) {
    if (paths.isEmpty) return null;

    final index = active == null
        ? (delta > 0 ? -1 : 0)
        : paths.indexOf(active!);

    return paths[(index + delta) % paths.length];
  }

  void save() {
    void store(String key, List<String> values) {
      if (!listEquals(preferences.strings(key), values)) {
        preferences.save(key, values);
      }
    }

    final path = active;

    if (path != null && _collapsed.containsKey(rootOf(path))) {
      _collapsed[rootOf(path)] = path;
    }

    // The first entry is the selected path, or an empty string for Home.
    store('session', [active ?? '', ...paths]);
    store('collapsedTabs', _collapsed.values.toList());
    store('worktreeTabs', [
      for (final path in paths)
        if (_links[path] case final link?) ...[path, link.root, link.label],
    ]);
  }
}

typedef _Tab = ({
  String path,
  String root,
  int count,
  bool first,
  bool last,
  bool collapsed,
});

class RepositoryTabs extends StatefulWidget {
  const RepositoryTabs({
    super.key,
    required this.session,
    required this.onSelect,
    required this.onClose,
  });

  final TabSession session;
  final ValueChanged<String> onSelect;
  final ValueChanged<String> onClose;

  @override
  State<RepositoryTabs> createState() => _RepositoryTabsState();
}

class _RepositoryTabsState extends State<RepositoryTabs> {
  static const width = 168.0;
  final scroll = ScrollController();
  (String?, int)? lastSelection;

  TabSession get session => widget.session;

  @override
  void dispose() {
    scroll.dispose();
    super.dispose();
  }

  List<_Tab> get visible {
    final tabs = <_Tab>[];

    for (final entry in session.groups.entries) {
      final root = entry.key;
      final members = entry.value;
      final collapsed = session.collapsedTab(root);

      for (final path in collapsed == null ? members : [collapsed]) {
        tabs.add((
          path: path,
          root: root,
          count: members.length,
          first: collapsed != null || path == members.first,
          last: collapsed != null || path == members.last,
          collapsed: collapsed != null,
        ));
      }
    }

    return tabs;
  }

  void revealActive(int index) {
    final selection = (session.active, index);

    if (selection == lastSelection) return;

    lastSelection = selection;

    if (index < 0) return;

    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || !scroll.hasClients || selection != lastSelection) return;

      final position = scroll.position;
      final left = width * index;
      final right = left + width - position.viewportDimension;

      if (left < scroll.offset) {
        scroll.jumpTo(left);
      } else if (right > scroll.offset) {
        scroll.jumpTo(right.clamp(0, position.maxScrollExtent));
      }
    });
  }

  void toggle(_Tab tab) => setState(() => session.toggleGroup(tab.root));

  void move(String path, String target) {
    final from = session.paths.indexOf(path);
    final to = session.paths.indexOf(target);

    if (from < 0 || to < 0) return;

    setState(() => session.move(from, to));
  }

  void openMenu(_Tab tab, Offset position) {
    final first = session.paths.first;
    final last = session.paths.last;
    final unit = tab.count > 1 ? 'group' : 'tab';
    final label = session._links[tab.path]?.label ?? p.basename(tab.path);

    showActionMenu(
      context: context,
      position: position,
      header: MenuHeading(title: label, icon: LucideIcons.folderGit2),
      actions: [
        MenuAction(
          'Copy repository path',
          LucideIcons.copy,
          () => Clipboard.setData(ClipboardData(text: tab.path)),
        ),
        if (tab.path != tab.root)
          MenuAction(
            'Open main worktree',
            LucideIcons.folder,
            () => widget.onSelect(tab.root),
          ),
        if (tab.count > 1)
          MenuAction(
            tab.collapsed ? 'Expand group' : 'Collapse group',
            tab.collapsed
                ? LucideIcons.chevronsRight
                : LucideIcons.chevronsLeft,
            () => toggle(tab),
          ),
        if (tab.root != session.rootOf(first))
          MenuAction(
            'Move $unit to start',
            LucideIcons.arrowLeftToLine,
            () => move(tab.path, first),
          ),
        if (tab.root != session.rootOf(last))
          MenuAction(
            'Move $unit to end',
            LucideIcons.arrowRightToLine,
            () => move(tab.path, last),
          ),
        MenuAction(
          'Close tab',
          LucideIcons.x,
          () => widget.onClose(tab.path),
          dividerBefore: true,
        ),
      ],
    );
  }

  Widget title(_Tab tab, bool selected) {
    final link = session._links[tab.path];
    final repository = p.basename(tab.root);
    final label = link?.label ?? repository;

    return Tooltip(
      message: link == null ? tab.path : '$label\n${tab.path}',
      child: Container(
        color: Colors.transparent,
        padding: EdgeInsets.only(left: tab.first && tab.count > 1 ? 0 : 12),
        child: Row(
          children: [
            if (!tab.first || tab.count == 1) ...[
              Icon(
                link == null ? LucideIcons.folder : LucideIcons.folderGit2,
                size: 15,
                color: selected ? accent : muted,
              ),
              const SizedBox(width: 7),
            ],
            Expanded(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (link != null && tab.first)
                    Text(
                      repository,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: captionStyle.copyWith(fontSize: 10),
                    ),
                  Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(color: selected ? ink : muted),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget tile(_Tab tab, int index) {
    final selected = tab.path == session.active;
    final grouped = tab.count > 1;
    final verb = tab.collapsed ? 'Expand' : 'Collapse';

    return Semantics(
      key: ValueKey(tab.path),
      selected: selected,
      child: Material(
        color: selected ? raised : panel,
        child: DecoratedBox(
          position: DecorationPosition.foreground,
          decoration: BoxDecoration(
            border: Border(
              top: selected
                  ? const BorderSide(color: accent, width: 2)
                  : BorderSide.none,
              bottom: grouped
                  ? BorderSide(color: blue.withValues(alpha: 0.42), width: 2)
                  : BorderSide.none,
              right: BorderSide(
                color: base,
                width: grouped && tab.last ? 4 : 1,
              ),
            ),
          ),
          child: InkWell(
            onTap: () => widget.onSelect(tab.path),
            onSecondaryTapUp: (event) => openMenu(tab, event.globalPosition),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (grouped && tab.first)
                  Tooltip(
                    message: '$verb ${p.basename(tab.root)} group',
                    child: TextButton(
                      onPressed: () => toggle(tab),
                      style: TextButton.styleFrom(
                        padding: const EdgeInsets.symmetric(horizontal: 6),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            tab.collapsed
                                ? LucideIcons.chevronRight
                                : LucideIcons.chevronDown,
                            size: 13,
                            color: blue,
                          ),
                          const SizedBox(width: 2),
                          CountBadge(tab.count, color: blue),
                        ],
                      ),
                    ),
                  ),
                Expanded(
                  child: ReorderableDragStartListener(
                    index: index,
                    child: title(tab, selected),
                  ),
                ),
                IconButton(
                  tooltip: 'Close tab',
                  onPressed: () => widget.onClose(tab.path),
                  icon: const Icon(LucideIcons.x, size: 15),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final tabs = visible;
    revealActive(tabs.indexWhere((tab) => tab.path == session.active));

    return Listener(
      onPointerSignal: (event) {
        if (event is! PointerScrollEvent || event.scrollDelta.dy == 0) return;

        GestureBinding.instance.pointerSignalResolver.register(event, (_) {
          if (scroll.hasClients) {
            scroll.position.pointerScroll(event.scrollDelta.dy);
          }
        });
      },
      child: ReorderableListView.builder(
        scrollController: scroll,
        physics: KeepVisiblePhysics(
          index: () => lastSelection?.$2 ?? -1,
          itemExtent: width,
        ),
        scrollDirection: Axis.horizontal,
        itemExtent: width,
        buildDefaultDragHandles: false,
        onReorderItem: (from, to) => move(tabs[from].path, tabs[to].path),
        itemCount: tabs.length,
        itemBuilder: (_, index) => tile(tabs[index], index),
      ),
    );
  }
}
