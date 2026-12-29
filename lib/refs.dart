import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'preferences.dart';
import 'repository.dart';
import 'revision_drag.dart';
import 'revisions.dart';
import 'worktree.dart';

enum RefGroup {
  worktree(
    'worktrees',
    'Worktrees',
    LucideIcons.folderGit2,
  ),
  local(
    'refs/heads',
    'Local branches',
    LucideIcons.gitBranch,
  ),
  remote(
    'refs/remotes',
    'Remotes',
    LucideIcons.cloud,
  ),
  tag(
    'refs/tags',
    'Tags',
    LucideIcons.tag,
  ),
  stash(
    'stash',
    'Stashes',
    LucideIcons.archive,
  );

  const RefGroup(this.prefix, this.label, this.icon);

  final String prefix, label;
  final IconData icon;
}

class RefNode {
  RefNode(this.group, this.path, this.name, this.depth, {this.worktree});

  final Worktree? worktree;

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
    List<Worktree> worktrees = const [],
  }) {
    final query = filter.toLowerCase();
    final checkouts = roots[RefGroup.worktree.prefix]!;

    if (worktrees.length > 1) {
      for (final tree in worktrees) {
        if (!'${tree.label} ${tree.path}'.toLowerCase().contains(query)) {
          continue;
        }

        checkouts.count++;
        checkouts.leaves.add(
          RefNode(
            RefGroup.worktree,
            tree.path,
            tree.label,
            1,
            worktree: tree,
          ),
        );
      }
    }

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
          parts.replaceRange(
            2,
            3 + '/'.allMatches(remote).length,
            [remote],
          );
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
          () => RefNode(
            node.group,
            '${node.path}/$part',
            part,
            node.depth + 1,
          ),
        );
        node.count++;
      }

      node.leaves.add(
        RefNode(
          node.group,
          path,
          parts.last,
          node.depth + 1,
        ),
      );
    }

    final section = roots[RefGroup.stash.prefix]!;

    for (final entry in stashes.entries) {
      if (!'${entry.key} ${entry.value}'.toLowerCase().contains(query)) {
        continue;
      }

      section.count++;
      section.leaves.add(
        RefNode(
          RefGroup.stash,
          entry.key,
          entry.value,
          1,
        ),
      );
    }
  }

  final roots = {
    for (final group in RefGroup.values)
      group.prefix: RefNode(
        group,
        group.prefix,
        group.label,
        0,
      ),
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
      if (section.group == RefGroup.worktree && section.count == 0) continue;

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
    this.onBranch,
    this.onWorktree,
  });

  final Repository repo;
  final VoidCallback onChanges;
  final ValueChanged<String> onRef;
  final ItemMenu<String> onMenu, onStash;
  final bool changesSelected;
  final RevisionDrop onDrop;
  final ValueChanged<String>? onBranch;
  final ValueChanged<Worktree>? onWorktree;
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

      if (saved.first == 'v1') expanded.add(RefGroup.worktree.prefix);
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
      worktrees: widget.repo.worktrees,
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
    preferences.save(preferenceKey, ['v2', ...expanded]);
  }

  Widget nodeRow(BuildContext context, int index) {
    final node = rows[index];

    if (node.worktree case final tree?) {
      return _WorktreeRow(
        tree: tree,
        current: tree.path == widget.repo.root,
        onOpen: () => widget.onWorktree?.call(tree),
      );
    }

    final active = node.path == current;
    final open = filtering || expanded.contains(node.path);
    final folder = node.folder;
    final stash = node.group == RefGroup.stash && !folder;
    final indent = (node.depth * 13.0).clamp(0.0, 76.0);
    final branch =
        !folder &&
        (node.group == RefGroup.local || node.group == RefGroup.remote);
    final occupied = !active && branch
        ? widget.repo.checkoutFor(node.path)
        : null;
    final remote = node.remoteRoot;
    final tone = active
        ? green
        : remote || (node.group == RefGroup.remote && !folder)
        ? blue
        : muted;
    final icon = folder && !remote
        ? (open ? LucideIcons.folderOpen : LucideIcons.folderClosed)
        : node.group.icon;

    void activate() {
      if (folder) {
        if (!filtering) toggle(node.path);
      } else {
        widget.onRef(node.path);
      }
    }

    void menu(Offset position) {
      final open = stash ? widget.onStash : widget.onMenu;
      open(node.path, position);
    }

    final row = Material(
      color: active ? green.withValues(alpha: 0.08) : panel,
      child: InkWell(
        onTap: stash ? null : activate,
        onDoubleTap: branch && widget.onBranch != null
            ? () => widget.onBranch!(node.path)
            : null,
        onTapUp: stash ? (event) => menu(event.globalPosition) : null,
        onSecondaryTapUp: folder ? null : (event) => menu(event.globalPosition),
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
                Icon(
                  icon,
                  size: 14,
                  color: tone,
                ),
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
              if (occupied != null)
                IconButton(
                  tooltip: 'Open worktree\n${occupied.path}',
                  onPressed: () => widget.onWorktree?.call(occupied),
                  icon: const Icon(
                    LucideIcons.folderGit2,
                    size: 14,
                    color: blue,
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
                MenuTrigger(
                  tooltip: 'Ref actions',
                  onOpen: menu,
                  icon: LucideIcons.ellipsis,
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

      return DropSurface<Revision>(
        key: ValueKey('publish:${node.name}'),
        accepts: (source) =>
            source.repo == widget.repo &&
            source.local &&
            widget.repo.remotes.contains(node.name),
        onDrop: (event) => widget.onPublish!(event.data, node.name),
        child: tile,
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
          height: 38,
          icon: LucideIcons.fileDiff,
          active: widget.changesSelected,
          color: accent,
          onTap: widget.onChanges,
          trailing: CountBadge(
            widget.repo.tree.count,
            color: widget.repo.tree.hasConflicts ? accent : silver,
          ),
        ),
        divider,
        SearchField(
          controller: search,
          hint: 'Filter refs',
          icon: LucideIcons.listFilter,
          clearLabel: 'Clear ref filter',
          onChanged: (_) => filter(),
        ),
        divider,
        Expanded(
          child: rows.isEmpty
              ? const Center(child: Text('No matching refs'))
              : ListView.builder(
                  controller: scroll,
                  itemExtentBuilder: (i, _) => i < rows.length
                      ? (rows[i].worktree == null ? 30 : 44)
                      : null,
                  itemBuilder: nodeRow,
                  itemCount: rows.length,
                ),
        ),
      ],
    ),
  );
}

class _WorktreeRow extends StatelessWidget {
  const _WorktreeRow({
    required this.tree,
    required this.current,
    required this.onOpen,
  });

  final Worktree tree;
  final bool current;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) => Material(
    color: current ? raised : panel,
    child: InkWell(
      onTap: onOpen,
      onSecondaryTapUp: (event) => showActionMenu(
        context: context,
        position: event.globalPosition,
        header: MenuHeading(title: tree.label, icon: LucideIcons.folderGit2),
        actions: [
          if (!current)
            MenuAction(
              'Open worktree',
              LucideIcons.folderOpen,
              onOpen,
            ),
          MenuAction(
            'Copy worktree path',
            LucideIcons.copy,
            () => Clipboard.setData(ClipboardData(text: tree.path)),
          ),
        ],
      ),
      child: Tooltip(
        message: tree.path,
        child: Padding(
          padding: const EdgeInsets.only(left: 20, right: 12),
          child: Row(
            children: [
              Icon(
                tree.prunable
                    ? LucideIcons.triangleAlert
                    : tree.locked
                    ? LucideIcons.lock
                    : LucideIcons.folderGit2,
                size: 15,
                color: current
                    ? green
                    : tree.prunable
                    ? accent
                    : muted,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      tree.label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: bodyStyle.copyWith(color: current ? green : ink),
                    ),
                    Text(
                      tree.path,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: captionStyle.copyWith(fontSize: 10),
                    ),
                  ],
                ),
              ),
              if (current)
                const Icon(
                  LucideIcons.check,
                  size: 13,
                  color: green,
                ),
            ],
          ),
        ),
      ),
    ),
  );
}
