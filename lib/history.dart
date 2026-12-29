import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'repository.dart';
import 'revision_drag.dart';
import 'revisions.dart';
import 'style.dart';

const colors = [accent, blue, green, Color(0xffed86ac), Color(0xffd0db73)];

class GraphRow {
  GraphRow(this.commit, this.lane, this.before, this.after);

  final Commit commit;
  final int lane;
  final List<String> before, after;
}

List<GraphRow> layout(List<Commit> history) {
  final lanes = <String>[];
  final rows = <GraphRow>[];

  for (final commit in history) {
    final before = [...lanes];
    var index = lanes.indexOf(commit.id);

    if (index < 0) {
      index = lanes.length;
    } else {
      lanes.removeAt(index);
    }

    var next = index;

    for (final parent in commit.parents) {
      if (!lanes.contains(parent)) lanes.insert(next++, parent);
    }

    rows.add(GraphRow(commit, index, before, [...lanes]));
  }

  return rows;
}

class GraphPainter extends CustomPainter {
  GraphPainter(this.row);

  final GraphRow row;

  @override
  void paint(Canvas canvas, Size size) {
    final middle = size.height / 2;
    final pen = Paint()
      ..strokeWidth = 2
      ..style = PaintingStyle.stroke;

    double x(int index) => 16 + 13.0 * index;

    void connect(int from, int to, double start) {
      final path = Path()
        ..moveTo(x(from), start)
        ..cubicTo(x(from), middle + 6, x(to), middle + 4, x(to), size.height);
      pen.color = colors[to % colors.length];

      canvas.drawPath(path, pen);
    }

    for (final (i, id) in row.before.indexed) {
      if (id == row.commit.id) {
        pen.color = colors[i % colors.length];
        canvas.drawLine(Offset(x(i), 0), Offset(x(i), middle), pen);
      } else {
        connect(i, row.after.indexOf(id), 0);
      }
    }

    for (final parent in row.commit.parents) {
      connect(row.lane, row.after.indexOf(parent), middle);
    }

    final center = Offset(x(row.lane), middle);
    pen
      ..color = colors[row.lane % colors.length]
      ..style = PaintingStyle.fill;
    canvas.drawCircle(center, 5, pen);
    pen.color = base;
    canvas.drawCircle(center, 2, pen);
  }

  @override
  bool shouldRepaint(GraphPainter oldDelegate) => oldDelegate.row != row;
}

class History extends StatefulWidget {
  const History({
    super.key,
    required this.repo,
    required this.selected,
    required this.onSelect,
    required this.onMore,
    required this.onMenu,
    required this.search,
    required this.onRefMenu,
    required this.onDrop,
  });

  final Repository repo;
  final String? selected;
  final ValueChanged<Commit> onSelect;
  final ValueChanged<Commit> onMenu;
  final VoidCallback? onMore;
  final FocusNode search;
  final ValueChanged<String> onRefMenu;
  final RevisionDrop onDrop;

  @override
  State<History> createState() => HistoryState();
}

class HistoryState extends State<History> {
  final scroll = ScrollController();
  final query = TextEditingController();
  late List<GraphRow> rows;
  late double width;
  final tags = <String, List<String>>{};

  @override
  void initState() {
    super.initState();
    update();
  }

  @override
  void didUpdateWidget(History oldWidget) {
    super.didUpdateWidget(oldWidget);

    if (oldWidget.repo != widget.repo) update();
  }

  void update() {
    rows = layout(widget.repo.commits);
    width = rows.fold<double>(56, (w, r) => math.max(w, 38 + 13.0 * r.lane));
    tags.clear();

    for (final ref in widget.repo.refs.entries) {
      final group = tags[ref.value] ??= [];

      if (ref.key == widget.repo.currentRef) {
        group.insert(0, ref.key);
      } else {
        group.add(ref.key);
      }
    }
  }

  bool reveal(String id) {
    final index = rows.indexWhere((r) => r.commit.id == id);

    if (index < 0) return false;

    query.clear();
    widget.onSelect(rows[index].commit);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (scroll.hasClients) {
        scroll.jumpTo(math.min(index * 36.0, scroll.position.maxScrollExtent));
      }
    });

    return true;
  }

  Widget badge(String ref, double maxWidth) {
    final point = Revision.ref(widget.repo, ref);
    final color = point.current
        ? green
        : point.tag
        ? accent
        : blue;
    final icon = point.tag
        ? LucideIcons.tag
        : point.remote
        ? LucideIcons.cloud
        : LucideIcons.gitBranch;

    return RevisionHandle(
      key: ValueKey(ref),
      revision: point,
      onDrop: widget.onDrop,
      child: Tooltip(
        message: '${point.label} • Drag onto another branch or commit',
        child: InkWell(
          onSecondaryTap: () => widget.onRefMenu(ref),
          child: Container(
            constraints: BoxConstraints(maxWidth: maxWidth),
            margin: const EdgeInsets.only(right: 6),
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
            decoration: BoxDecoration(
              color: color.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(4),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(icon, size: 12, color: color),
                const SizedBox(width: 4),
                Flexible(
                  child: Text(
                    point.label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 11,
                      color: color,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  @override
  void dispose() {
    query.dispose();
    scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final filter = query.text.toLowerCase();
    final visible = filter.isEmpty
        ? rows
        : rows.where((row) {
            final c = row.commit;

            return '${c.subject} ${c.author} ${c.id} ${tags[c.id] ?? ''}'
                .toLowerCase()
                .contains(filter);
          }).toList();

    return Column(
      children: [
        TextField(
          controller: query,
          focusNode: widget.search,
          decoration: InputDecoration(
            hintText: 'Search loaded commits, authors or refs',
            border: InputBorder.none,
            prefixIcon: const Icon(Icons.search, size: 18),
            suffixIcon: filter.isEmpty
                ? null
                : IconButton(
                    onPressed: () => setState(query.clear),
                    icon: const Icon(Icons.close, size: 16),
                  ),
          ),
          onChanged: (_) => setState(() {}),
        ),
        divider,
        if (visible.isEmpty)
          Padding(
            padding: const EdgeInsets.all(24),
            child: Text(
              rows.isEmpty ? 'No commits yet' : 'No matching commits',
            ),
          ),
        Expanded(
          child: LayoutBuilder(
            builder: (_, box) => ListView.builder(
              controller: scroll,
              itemExtent: 36,
              itemCount: visible.length + (widget.onMore == null ? 0 : 1),
              itemBuilder: (_, i) {
                if (i == visible.length) {
                  return TextButton(
                    onPressed: widget.onMore,
                    child: const Text('Load older commits'),
                  );
                }

                final row = visible[i];
                final commit = row.commit;
                final refs = tags[commit.id] ?? [];
                final count = math.min(
                  box.maxWidth >= 630 ? 2 : 1,
                  refs.length,
                );
                final point = Revision.commit(widget.repo, commit);

                return Material(
                  color: widget.selected == commit.id ? edge : base,
                  child: InkWell(
                    onTap: () => widget.onSelect(commit),
                    onSecondaryTap: () => widget.onMenu(commit),
                    child: Row(
                      children: [
                        if (filter.isEmpty)
                          RevisionHandle(
                            revision: point,
                            onDrop: widget.onDrop,
                            child: ClipRect(
                              child: CustomPaint(
                                size: Size(
                                  math.min(width, box.maxWidth * 0.25),
                                  36,
                                ),
                                painter: GraphPainter(row),
                              ),
                            ),
                          )
                        else
                          const SizedBox(width: 12),
                        if (refs.isNotEmpty && box.maxWidth > 300) ...[
                          for (final ref in refs.take(count))
                            badge(
                              ref,
                              math.min(166, box.maxWidth * 0.31 / count),
                            ),
                          if (refs.length > count)
                            Tooltip(
                              message: refs.skip(count).join('\n'),
                              child: Text(
                                '+${refs.length - count}  ',
                                style: mono.copyWith(color: muted),
                              ),
                            ),
                        ],
                        Expanded(
                          child: RevisionHandle(
                            revision: point,
                            onDrop: widget.onDrop,
                            child: SizedBox.expand(
                              child: Align(
                                alignment: Alignment.centerLeft,
                                child: Text(
                                  commit.subject,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                            ),
                          ),
                        ),
                        if (box.maxWidth > 520)
                          SizedBox(
                            width: 110,
                            child: Text(
                              commit.author,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                color: muted,
                                fontSize: 12,
                              ),
                            ),
                          ),
                        if (box.maxWidth > 390)
                          Text(commit.date, style: mono.copyWith(color: muted)),
                        const SizedBox(width: 14),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}
