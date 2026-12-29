import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'repository.dart';
import 'revision_drag.dart';
import 'revisions.dart';

const colors = [accent, blue, green, Color(0xffed86ac), Color(0xffd0db73)];

class GraphRow {
  GraphRow(this.commit, this.lane, this.before, this.after);

  final Commit commit;
  final int lane;
  final List<String> before, after;
}

List<GraphRow> layout(List<Commit> history, {List<String> initial = const []}) {
  final lanes = [...initial];
  var before = initial;
  final rows = <GraphRow>[];

  for (final commit in history) {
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

    final after = [...lanes];
    rows.add(GraphRow(commit, index, before, after));
    before = after;
  }

  return rows;
}

class GraphPainter extends CustomPainter {
  GraphPainter(this.row, this.lanes);

  final int lanes;

  final GraphRow row;

  @override
  void paint(Canvas canvas, Size size) {
    final middle = size.height / 2;
    final pen = Paint()
      ..strokeWidth = 2
      ..style = PaintingStyle.stroke;

    final spacing = math.min(13.0, (size.width - 26) / math.max(1, lanes - 1));
    final outputs = {for (final (i, id) in row.after.indexed) id: i};

    double x(int index) => 14 + spacing * index;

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
        connect(i, outputs[id]!, 0);
      }
    }

    for (final parent in row.commit.parents) {
      connect(row.lane, outputs[parent]!, middle);
    }

    final center = Offset(x(row.lane), middle);
    pen
      ..color = colors[row.lane % colors.length]
      ..style = PaintingStyle.fill;
    canvas.drawCircle(center, row.commit.parents.length > 1 ? 6 : 4.5, pen);
    pen.color = base;
    canvas.drawCircle(center, 2, pen);
  }

  @override
  bool shouldRepaint(GraphPainter oldDelegate) =>
      oldDelegate.row != row || oldDelegate.lanes != lanes;
}

class History extends StatefulWidget {
  const History({
    super.key,
    required this.repo,
    required this.selected,
    required this.onSelect,
    required this.onMenu,
    required this.search,
    required this.onRefMenu,
    required this.onDrop,
  });

  final Repository repo;
  final String? selected;
  final ValueChanged<Commit> onSelect;
  final ValueChanged<Commit> onMenu;
  final FocusNode search;
  final ValueChanged<String> onRefMenu;
  final RevisionDrop onDrop;

  @override
  State<History> createState() => HistoryState();
}

class HistoryState extends State<History> {
  final scroll = ScrollController();
  final query = TextEditingController();
  final rows = <GraphRow>[];
  final tags = <String, List<String>>{};
  int lanes = 1;
  int? next;
  String? scope;
  Timer? debounce;
  int generation = 0;
  bool loading = false;
  String? error;

  String get filter => query.text.trim().toLowerCase();
  double get width => math.max(46, 26 + 13.0 * (lanes - 1));

  @override
  void initState() {
    super.initState();
    scroll.addListener(nearEnd);
    update();
  }

  @override
  void didUpdateWidget(History oldWidget) {
    super.didUpdateWidget(oldWidget);
    final old = oldWidget.repo;
    final repo = widget.repo;

    if (old != repo &&
        (old.head != repo.head ||
            old.currentRef != repo.currentRef ||
            !mapEquals(old.refs, repo.refs))) {
      update();
    }
  }

  void update() {
    tags.clear();

    for (final ref in widget.repo.refs.entries) {
      final group = tags[ref.value] ??= [];

      if (ref.key == widget.repo.currentRef) {
        group.insert(0, ref.key);
      } else {
        group.add(ref.key);
      }
    }

    if (!widget.repo.refs.containsKey(scope)) scope = null;

    reset();
  }

  void append(LogPage page) {
    final batch = filter.isEmpty
        ? layout(page.commits, initial: rows.lastOrNull?.after ?? const [])
        : [
            for (final commit in page.commits)
              GraphRow(commit, 0, const [], const []),
          ];

    for (final row in batch) {
      lanes = math.max(lanes, math.max(row.lane + 1, row.after.length));
    }

    rows.addAll(batch);
    next = page.next;
    loading = false;
  }

  void reset({bool selectTip = false}) {
    generation++;
    debounce?.cancel();
    rows.clear();
    next = null;
    lanes = 1;
    error = null;

    if (filter.isEmpty && scope == null) {
      append(widget.repo.firstPage);
    } else {
      loading = true;
      debounce = Timer(
        filter.isEmpty ? Duration.zero : const Duration(milliseconds: 180),
        () => loadPage(0, selectTip: selectTip),
      );
    }
  }

  Future<void> loadPage(int offset, {bool selectTip = false}) async {
    final token = generation;
    final request = LogRequest(
      widget.repo.root,
      offset: offset,
      query: filter,
      revision: widget.repo.refs[scope],
      matchingRefs: {
        if (filter.isNotEmpty)
          for (final ref in widget.repo.refs.entries)
            if (ref.key
                .split('/')
                .skip(2)
                .join('/')
                .toLowerCase()
                .contains(filter))
              ref.value,
      },
    );
    setState(() {
      loading = true;
      error = null;
    });

    try {
      final page = await request.load();

      if (!mounted || token != generation) return;

      setState(() => append(page));

      if (selectTip && page.commits.isNotEmpty) {
        widget.onSelect(page.commits.first);
      }
    } catch (e) {
      if (!mounted || token != generation) return;

      setState(() {
        loading = false;
        error = e.toString();
      });
    }
  }

  void nearEnd() {
    if (!loading &&
        error == null &&
        next != null &&
        scroll.position.extentAfter < 350) {
      loadPage(next!);
    }
  }

  void search() {
    if (scroll.hasClients) scroll.jumpTo(0);

    setState(reset);
  }

  void showRef(String? ref) {
    if (scroll.hasClients) scroll.jumpTo(0);

    setState(() {
      scope = ref;
      query.clear();
      reset(selectTip: ref != null);
    });
  }

  void reveal(String ref) {
    final index = rows.indexWhere((r) => r.commit.id == widget.repo.refs[ref]);

    if (index < 0 || filter.isNotEmpty) {
      showRef(ref);

      return;
    }

    widget.onSelect(rows[index].commit);
    scroll.jumpTo(math.min(index * 36.0, scroll.position.maxScrollExtent));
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
    debounce?.cancel();
    query.dispose();
    scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: query,
                focusNode: widget.search,
                style: const TextStyle(fontSize: 13),
                decoration: InputDecoration(
                  hintText: 'Search commits, authors or refs',
                  border: InputBorder.none,
                  prefixIcon: const Icon(LucideIcons.search, size: 15),
                  suffixIcon: filter.isEmpty
                      ? null
                      : IconButton(
                          tooltip: 'Clear search',
                          onPressed: () {
                            query.clear();
                            search();
                          },
                          icon: const Icon(Icons.close, size: 16),
                        ),
                ),
                onChanged: (_) => search(),
              ),
            ),
            if (loading)
              const SizedBox.square(
                dimension: 14,
                child: CircularProgressIndicator(strokeWidth: 2),
              )
            else
              Text(
                '${rows.length}${next == null ? '' : '+'}',
                style: mono.copyWith(color: muted),
              ),
            const SizedBox(width: 14),
          ],
        ),
        divider,
        if (scope != null)
          item(
            title: scope!.split('/').skip(2).join('/'),
            icon: LucideIcons.gitBranch,
            onTap: () => showRef(null),
            trailing: const Tooltip(
              message: 'Show all refs',
              child: Icon(Icons.close, size: 14),
            ),
          ),
        if (error != null)
          Flexible(
            child: SingleChildScrollView(
              child: Column(
                children: [
                  Text(error!),
                  action('Retry', Icons.refresh, () => loadPage(next ?? 0)),
                ],
              ),
            ),
          )
        else if (rows.isEmpty && !loading)
          Padding(
            padding: const EdgeInsets.all(24),
            child: Text(
              filter.isEmpty ? 'No commits yet' : 'No matching commits',
            ),
          ),
        Expanded(
          child: LayoutBuilder(
            builder: (_, box) => ListView.builder(
              controller: scroll,
              itemExtent: 36,
              itemCount: rows.length + (next == null ? 0 : 1),
              itemBuilder: (_, i) {
                if (i == rows.length) {
                  return TextButton(
                    onPressed: loading ? null : () => loadPage(next!),
                    child: Text(loading ? 'Loading…' : 'Load older commits'),
                  );
                }

                final row = rows[i];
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
                                painter: GraphPainter(row, lanes),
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
