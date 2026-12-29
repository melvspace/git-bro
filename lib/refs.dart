import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'preferences.dart';
import 'repository.dart';
import 'revision_drag.dart';
import 'revisions.dart';

enum RefGroup {
  local('refs/heads', 'Local branches', LucideIcons.gitBranch),
  remote('refs/remotes', 'Remotes', LucideIcons.cloud),
  tag('refs/tags', 'Tags', LucideIcons.tag),
  stash('stash', 'Stashes', LucideIcons.archive);

  const RefGroup(this.prefix, this.label, this.icon);

  final String prefix, label;
  final IconData icon;
}

class RefNode {
  RefNode(this.group, this.path, this.name, this.depth);

  final RefGroup group;
  final String path, name;
  final int depth;
  final folders = <String, RefNode>{};
  final leaves = <RefNode>[];
  int count = 0;

  bool get section => depth == 0;
  bool get remoteRoot => group == RefGroup.remote && depth == 1;
  bool get folder => section || count > 0 || remoteRoot;
}

class RefTree {
  RefTree(
    Iterable<String> refs,
    Map<String, String> stashes, {
    String filter = '',
    List<String> remotes = const [],
  }) {
    final query = filter.toLowerCase();

    final remoteRoot = roots[RefGroup.remote.prefix]!;

    for (final name in remotes) {
      if (!name.toLowerCase().contains(query)) continue;

      remoteRoot.folders[name] = RefNode(
        RefGroup.remote,
        '${remoteRoot.path}/$name',
        name,
        1,
      );
    }

    for (final path in refs) {
      final parts = path.split('/');

      if (parts[1] == 'remotes') {
        final remote = remotes
            .where((name) => path.startsWith('refs/remotes/$name/'))
            .firstOrNull;

        if (remote != null && remote.contains('/')) {
          parts.replaceRange(2, 3 + '/'.allMatches(remote).length, [remote]);
        }
      }

      final parent = roots['${parts[0]}/${parts[1]}'];

      if (parent == null ||
          !path
              .substring(parent.path.length + 1)
              .toLowerCase()
              .contains(query)) {
        continue;
      }

      var node = parent;
      node.count++;

      for (var i = 2; i < parts.length - 1; i++) {
        final part = parts[i];
        node = node.folders.putIfAbsent(
          part,
          () => RefNode(node.group, '${node.path}/$part', part, node.depth + 1),
        );
        node.count++;
      }

      node.leaves.add(RefNode(node.group, path, parts.last, node.depth + 1));
    }

    final section = roots[RefGroup.stash.prefix]!;

    for (final entry in stashes.entries) {
      if (!'${entry.key} ${entry.value}'.toLowerCase().contains(query)) {
        continue;
      }

      section.count++;
      section.leaves.add(RefNode(RefGroup.stash, entry.key, entry.value, 1));
    }
  }

  final roots = {
    for (final group in RefGroup.values)
      group.prefix: RefNode(group, group.prefix, group.label, 0),
  };

  List<RefNode> visible(Set<String> expanded, {bool searching = false}) {
    final rows = <RefNode>[];

    void visit(RefNode node) {
      rows.add(node);

      if (!searching && !expanded.contains(node.path)) return;

      node.folders.values.forEach(visit);
      rows.addAll(node.leaves);
    }

    for (final section in roots.values) {
      if (!searching || section.count > 0) visit(section);
    }

    return rows;
  }
}

class ReferencePanel extends ConsumerStatefulWidget {
  const ReferencePanel({
    super.key,
    required this.repo,
    required this.onChanges,
    required this.onRef,
    required this.onMenu,
    required this.onStash,
    required this.changesSelected,
    required this.onDrop,
    this.onPublish,
  });

  final Repository repo;
  final VoidCallback onChanges;
  final ValueChanged<String> onRef, onMenu, onStash;
  final bool changesSelected;
  final RevisionDrop onDrop;
  final void Function(Revision, String)? onPublish;

  @override
  ConsumerState<ReferencePanel> createState() => _ReferencePanelState();
}

class _ReferencePanelState extends ConsumerState<ReferencePanel> {
  final search = TextEditingController();
  final scroll = ScrollController();
  late final preferences = ref.read(preferencesProvider);
  late final expanded = <String>{};
  late RefTree tree;
  late List<RefNode> rows;

  String get preferenceKey => 'folders:${widget.repo.root}';
  String get current => 'refs/heads/${widget.repo.branch}';
  bool get filtering => search.text.trim().isNotEmpty;

  @override
  void initState() {
    super.initState();
    final saved = preferences.strings(preferenceKey);

    if (saved.isEmpty) {
      expanded.addAll(RefGroup.values.map((g) => g.prefix));
      expandCurrent();
    } else {
      expanded.addAll(saved.skip(1));
    }

    rebuildTree();
  }

  @override
  void didUpdateWidget(ReferencePanel oldWidget) {
    super.didUpdateWidget(oldWidget);

    if (oldWidget.repo == widget.repo) return;

    if (oldWidget.repo.branch != widget.repo.branch) expandCurrent();

    rebuildTree();
  }

  @override
  void dispose() {
    search.dispose();
    scroll.dispose();
    super.dispose();
  }

  void expandCurrent() {
    var path = current;

    while (path.lastIndexOf('/') > 4) {
      path = path.substring(0, path.lastIndexOf('/'));
      expanded.add(path);
    }
  }

  void rebuildTree() {
    tree = RefTree(
      widget.repo.refs.keys,
      widget.repo.stashes,
      filter: search.text.trim(),
      remotes: widget.repo.remotes,
    );
    rows = tree.visible(expanded, searching: filtering);
  }

  void filter() {
    setState(rebuildTree);

    if (scroll.hasClients) scroll.jumpTo(0);
  }

  void toggle(String path) {
    setState(() {
      if (!expanded.add(path)) expanded.remove(path);

      rows = tree.visible(expanded);
    });
    preferences.save(preferenceKey, ['v1', ...expanded]);
  }

  Widget nodeRow(BuildContext context, int index) {
    final node = rows[index];
    final active = node.path == current;
    final open = filtering || expanded.contains(node.path);
    final folder = node.folder;
    final stash = node.group == RefGroup.stash && !folder;
    final indent = (node.depth * 13.0).clamp(0.0, 76.0);
    final remote = node.remoteRoot;
    final icon = folder && !remote
        ? (open ? LucideIcons.folderOpen : LucideIcons.folderClosed)
        : node.group.icon;

    void activate() {
      if (folder) {
        if (!filtering) toggle(node.path);
      } else if (stash) {
        widget.onStash(node.path);
      } else {
        widget.onRef(node.path);
      }
    }

    void menu() {
      if (stash) {
        widget.onStash(node.path);
      } else {
        widget.onMenu(node.path);
      }
    }

    final row = Material(
      color: active ? raised : panel,
      child: InkWell(
        onTap: activate,
        onSecondaryTap: folder ? null : menu,
        child: Padding(
          padding: EdgeInsets.only(left: 9 + indent, right: 6),
          child: Row(
            children: [
              if (folder) ...[
                Icon(
                  open ? LucideIcons.chevronDown : LucideIcons.chevronRight,
                  size: 13,
                  color: muted,
                ),
                const SizedBox(width: 5),
              ],
              if (!node.section) ...[
                Icon(icon, size: 14, color: active ? green : muted),
                const SizedBox(width: 7),
              ],
              Expanded(
                child: Tooltip(
                  message: stash ? node.name : node.path,
                  child: Text(
                    node.section ? node.name.toUpperCase() : node.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: node.section
                        ? sectionStyle
                        : TextStyle(color: active ? green : ink),
                  ),
                ),
              ),
              if (folder)
                Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: Text(
                    '${node.count}',
                    style: mono.copyWith(color: muted),
                  ),
                )
              else
                IconButton(
                  tooltip: 'Ref actions',
                  onPressed: menu,
                  icon: const Icon(
                    LucideIcons.ellipsis,
                    size: 15,
                    color: muted,
                  ),
                ),
            ],
          ),
        ),
      ),
    );

    if (folder) {
      final tile = open
          ? row
          : ExpandOnHover<Revision>(
              key: ValueKey(node.path),
              onExpand: activate,
              child: row,
            );

      if (!remote || widget.onPublish == null) return tile;

      return DragTarget<Revision>(
        key: ValueKey('publish:${node.name}'),
        onWillAcceptWithDetails: (event) =>
            event.data.repo == widget.repo &&
            event.data.local &&
            widget.repo.remotes.contains(node.name),
        onAcceptWithDetails: (event) =>
            widget.onPublish!(event.data, node.name),
        builder: (_, candidates, _) => DecoratedBox(
          position: DecorationPosition.foreground,
          decoration: BoxDecoration(
            border: candidates.isEmpty ? null : Border.all(color: accent),
          ),
          child: tile,
        ),
      );
    }

    if (stash) return row;

    return RevisionHandle(
      key: ValueKey(node.path),
      revision: Revision.ref(widget.repo, node.path),
      onDrop: widget.onDrop,
      child: row,
    );
  }

  @override
  Widget build(BuildContext context) => ColoredBox(
    color: panel,
    child: Column(
      children: [
        item(
          title: 'Changes',
          icon: LucideIcons.fileDiff,
          active: widget.changesSelected,
          color: accent,
          onTap: widget.onChanges,
          trailing: Text('${widget.repo.tree.count}', style: mono),
        ),
        divider,
        TextField(
          controller: search,
          style: const TextStyle(fontSize: 13),
          decoration: InputDecoration(
            hintText: 'Filter refs',
            border: InputBorder.none,
            prefixIcon: const Icon(LucideIcons.listFilter, size: 15),
            suffixIcon: filtering
                ? IconButton(
                    tooltip: 'Clear ref filter',
                    onPressed: () {
                      search.clear();
                      filter();
                    },
                    icon: const Icon(Icons.close, size: 15),
                  )
                : null,
          ),
          onChanged: (_) => filter(),
        ),
        divider,
        Expanded(
          child: rows.isEmpty
              ? const Center(child: Text('No matching refs'))
              : ListView.builder(
                  controller: scroll,
                  itemExtent: 30,
                  itemBuilder: nodeRow,
                  itemCount: rows.length,
                ),
        ),
      ],
    ),
  );
}
