import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:path/path.dart' as p;

import 'preferences.dart';

class TabSession {
  TabSession(this.preferences) {
    final saved = preferences.strings('session');
    paths.addAll(saved.skip(1).where(p.isAbsolute).toSet());

    if (paths.contains(saved.firstOrNull)) active = saved.first;
  }

  final Preferences preferences;
  final paths = <String>[];
  String? active;

  void select(String? path) {
    if (path != null && !paths.contains(path)) paths.add(path);

    active = path;
    save();
  }

  void close(String path) {
    final index = paths.indexOf(path);

    if (index < 0) return;

    paths.removeAt(index);

    if (active == path) {
      active = paths.elementAtOrNull(index) ?? paths.lastOrNull;
    }

    save();
  }

  void move(int oldIndex, int newIndex) {
    paths.insert(newIndex, paths.removeAt(oldIndex));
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
    // The first entry is the selected path, or an empty string for Home.
    preferences.save('session', [active ?? '', ...paths]);
  }
}

class RepositoryTabs extends StatefulWidget {
  const RepositoryTabs({
    super.key,
    required this.paths,
    this.labels = const {},
    required this.active,
    required this.onSelect,
    required this.onClose,
    required this.onMove,
  });

  final List<String> paths;
  final Map<String, String> labels;
  final String? active;
  final ValueChanged<String> onSelect;
  final ValueChanged<String> onClose;
  final ReorderCallback onMove;

  @override
  State<RepositoryTabs> createState() => _RepositoryTabsState();
}

class _RepositoryTabsState extends State<RepositoryTabs> {
  static const width = 168.0;
  final scroll = ScrollController();

  @override
  void initState() {
    super.initState();
    revealActive();
  }

  @override
  void didUpdateWidget(RepositoryTabs oldWidget) {
    super.didUpdateWidget(oldWidget);

    if (oldWidget.active != widget.active ||
        !listEquals(oldWidget.paths, widget.paths)) {
      revealActive();
    }
  }

  void revealActive() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || !scroll.hasClients || widget.active == null) return;

      final index = widget.paths.indexOf(widget.active!);

      if (index < 0) return;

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

  @override
  void dispose() {
    scroll.dispose();
    super.dispose();
  }

  void openMenu(String tab, Offset position) {
    final index = widget.paths.indexOf(tab);

    showActionMenu(
      context: context,
      position: position,
      header: MenuHeading(title: p.basename(tab), icon: LucideIcons.folderGit2),
      actions: [
        MenuAction(
          'Copy repository path',
          LucideIcons.copy,
          () => Clipboard.setData(ClipboardData(text: tab)),
        ),
        if (index > 0)
          MenuAction(
            'Move tab to start',
            LucideIcons.arrowLeftToLine,
            () => widget.onMove(index, 0),
          ),
        if (index < widget.paths.length - 1)
          MenuAction(
            'Move tab to end',
            LucideIcons.arrowRightToLine,
            () => widget.onMove(index, widget.paths.length - 1),
          ),
        MenuAction(
          'Close tab',
          LucideIcons.x,
          () => widget.onClose(tab),
          dividerBefore: true,
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) => Listener(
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
      scrollDirection: Axis.horizontal,
      itemExtent: width,
      buildDefaultDragHandles: false,
      onReorderItem: widget.onMove,
      itemCount: widget.paths.length,
      itemBuilder: (_, index) {
        final tab = widget.paths[index];
        final selected = tab == widget.active;
        final label = widget.labels[tab];

        return Semantics(
          key: ValueKey(tab),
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
                  right: const BorderSide(color: base),
                ),
              ),
              child: InkWell(
                onTap: () => widget.onSelect(tab),
                onSecondaryTapUp: (event) =>
                    openMenu(tab, event.globalPosition),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Expanded(
                      child: ReorderableDragStartListener(
                        index: index,
                        child: Tooltip(
                          message: tab,
                          child: ColoredBox(
                            color: Colors.transparent,
                            child: Padding(
                              padding: const EdgeInsets.only(left: 12),
                              child: Row(
                                children: [
                                  Icon(
                                    label == null
                                        ? LucideIcons.folder
                                        : LucideIcons.folderGit2,
                                    size: 15,
                                    color: selected ? accent : muted,
                                  ),
                                  const SizedBox(width: 7),
                                  Expanded(
                                    child: Text(
                                      label ?? p.basename(tab),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        color: selected ? ink : muted,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                    IconButton(
                      tooltip: 'Close tab',
                      onPressed: () => widget.onClose(tab),
                      icon: const Icon(LucideIcons.x, size: 15),
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    ),
  );
}
