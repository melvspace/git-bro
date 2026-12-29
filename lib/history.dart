import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'graph.dart';
import 'preferences.dart';
import 'repository.dart';
import 'revision_drag.dart';
import 'revisions.dart';

export 'graph.dart';

class History extends ConsumerStatefulWidget {
  const History({
    super.key,
    required this.repo,
    required this.selected,
    required this.onSelect,
    required this.onMenu,
    required this.search,
    required this.onRefMenu,
    required this.onBranch,
    required this.onDrop,
  });

  final Repository repo;
  final String? selected;
  final ValueChanged<Commit> onSelect;
  final ItemMenu<Commit> onMenu;
  final FocusNode search;
  final ItemMenu<String> onRefMenu;
  final ValueChanged<String> onBranch;
  final RevisionDrop onDrop;

  @override
  ConsumerState<History> createState() => HistoryState();
}

class HistoryState extends ConsumerState<History> {
  late final prefs = ref.read(preferencesProvider);
  late double? graphWidth = prefs.integer('graphWidth')?.toDouble();
  late bool fitGraph = prefs.integer('fitGraph') == 1;
  final scroll = ScrollController();
  final horizontal = ScrollController(keepScrollOffset: false);
  final query = TextEditingController();
  final rows = <GraphRow>[];
  final tags = <String, List<String>>{};
  int lanes = 1;
  GraphGeometry? _geometry;
  int? next;
  String? scope;
  Timer? debounce;
  int generation = 0;
  bool loading = false;
  String? error;

  String get filter => query.text.trim().toLowerCase();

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
        : [for (final commit in page.commits) GraphRow.filtered(commit)];

    for (final row in batch) {
      lanes = math.max(lanes, row.extent);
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
      tips: widget.repo.historyTips,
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
        select(rows.first);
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

  void resizeGraph(double delta) {
    final graph = _geometry;

    if (graph == null || delta == 0) return;

    final start = fitGraph ? graph.width : graphWidth ?? graph.width;
    final current = start.clamp(graph.minWidth, graph.maxWidth);

    setState(() {
      graphWidth = (current + delta).clamp(graph.minWidth, graph.maxWidth);
      fitGraph = false;
    });
  }

  void saveGraphWidth() {
    final width = graphWidth;

    if (width == null || fitGraph) return;

    prefs.save('graphWidth', width.round());

    if (prefs.integer('fitGraph') == 1) prefs.save('fitGraph', 0);
  }

  void toggleGraphFit() {
    setState(() => fitGraph = !fitGraph);
    prefs.save('fitGraph', fitGraph ? 1 : 0);
  }

  void select(GraphRow row) {
    widget.onSelect(row.commit);

    // Opening details can resize the graph. Use its final dimensions.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final graph = _geometry;

      if (!mounted || graph == null || !horizontal.hasClients) return;

      final target = graph.reveal(row.lane, horizontal.offset);

      if (target != horizontal.offset) {
        horizontal.animateTo(
          target,
          duration: const Duration(milliseconds: 150),
          curve: Curves.easeOut,
        );
      }
    });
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

    select(rows[index]);
    final top = index * GraphGeometry.rowHeight;
    scroll.jumpTo(math.min(top, scroll.position.maxScrollExtent));
  }

  Widget badge({
    required String ref,
    required GraphRow row,
    required double maxWidth,
  }) {
    final point = Revision.ref(widget.repo, ref);
    final color = revisionColor(point);
    final icon = revisionIcon(point);

    return Padding(
      key: ValueKey(ref),
      padding: const EdgeInsets.only(right: 6),
      child: RevisionHandle(
        revision: point,
        onDrop: widget.onDrop,
        child: InkWell(
          onTap: () => select(row),
          onDoubleTap: point.tag ? null : () => widget.onBranch(ref),
          onSecondaryTapUp: (event) =>
              widget.onRefMenu(ref, event.globalPosition),
          child: LabelChip(
            label: point.label,
            icon: icon,
            color: color,
            maxWidth: maxWidth,
          ),
        ),
      ),
    );
  }

  Widget commitTitle(GraphRow row) {
    final commit = row.commit;
    final subject = Text(
      commit.subject,
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
    );
    final refs = tags[commit.id];

    if (refs == null || refs.isEmpty) return subject;

    // Share the space left by the graph, author and date with the subject.
    return LayoutBuilder(
      builder: (_, box) {
        if (box.maxWidth < 120) return subject;

        final count = math.min(box.maxWidth >= 260 ? 2 : 1, refs.length);
        final more = refs.length - count;
        final budget = box.maxWidth * 0.70 - (more > 0 ? 36 : 0);
        final limit = math.min(166.0, budget / count - 6);

        return Row(
          children: [
            ConstrainedBox(
              constraints: BoxConstraints(maxWidth: budget),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  badge(
                    ref: refs.first,
                    row: row,
                    maxWidth: limit,
                  ),
                  if (count == 2)
                    Flexible(
                      child: badge(
                        ref: refs[1],
                        row: row,
                        maxWidth: 166,
                      ),
                    ),
                ],
              ),
            ),
            if (more > 0)
              Tooltip(
                message: refs.skip(count).join('\n'),
                child: Container(
                  constraints: const BoxConstraints(maxWidth: 36),
                  padding: const EdgeInsets.only(right: 6),
                  child: Text(
                    '+$more',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: mono.copyWith(color: muted),
                  ),
                ),
              ),
            Expanded(child: subject),
          ],
        );
      },
    );
  }

  @override
  void dispose() {
    debounce?.cancel();
    query.dispose();
    scroll.dispose();
    horizontal.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        SearchField(
          controller: query,
          focusNode: widget.search,
          hint: 'Search commits, authors or refs',
          onChanged: (_) => search(),
          trailing: loading
              ? const SizedBox.square(
                  dimension: 14,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (filter.isEmpty && lanes > 1)
                      IconButton(
                        tooltip: fitGraph
                            ? 'Restore graph width'
                            : 'Fit all $lanes lanes',
                        onPressed: toggleGraphFit,
                        icon: Icon(
                          fitGraph
                              ? LucideIcons.unfoldHorizontal
                              : LucideIcons.foldHorizontal,
                          size: 15,
                          color: fitGraph ? accent : muted,
                        ),
                      ),
                    Text(
                      '${rows.length}${next == null ? '' : '+'}',
                      style: mono.copyWith(color: muted),
                    ),
                  ],
                ),
        ),
        divider,
        if (scope != null)
          item(
            title: scope!.split('/').skip(2).join('/'),
            icon: LucideIcons.gitBranch,
            onTap: () => showRef(null),
            trailing: const Tooltip(
              message: 'Show all refs',
              child: Icon(LucideIcons.x, size: 14),
            ),
          ),
        if (error != null)
          Flexible(
            child: SingleChildScrollView(
              child: Column(
                children: [
                  Text(error!),
                  action(
                    'Retry',
                    LucideIcons.refreshCw,
                    () => loadPage(next ?? 0),
                  ),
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
            builder: (_, box) {
              final graph = filter.isEmpty
                  ? GraphGeometry.fit(
                      lanes,
                      box.maxWidth,
                      pixelRatio: MediaQuery.devicePixelRatioOf(context),
                      preferredWidth: graphWidth,
                      fitAll: fitGraph,
                    )
                  : null;
              _geometry = graph;

              final contentWidth = box.maxWidth - (graph?.titleStart ?? 12);
              final showAuthor = contentWidth >= GraphGeometry.authorThreshold;
              final showDate = contentWidth >= 300;

              final list = ListView.builder(
                controller: scroll,
                physics: KeepVisiblePhysics(
                  index: () => widget.selected == null
                      ? -1
                      : rows.indexWhere(
                          (row) => row.commit.id == widget.selected,
                        ),
                  itemExtent: GraphGeometry.rowHeight,
                ),
                itemExtent: GraphGeometry.rowHeight,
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
                  final point = Revision.commit(widget.repo, commit);
                  final selected = widget.selected == commit.id;

                  final title = Row(
                    children: [
                      Expanded(child: commitTitle(row)),
                      if (showAuthor)
                        Container(
                          width: 110,
                          padding: const EdgeInsets.symmetric(horizontal: 10),
                          child: Text(
                            commit.author,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              color: muted,
                              fontSize: 12,
                            ),
                          ),
                        )
                      else if (showDate)
                        const SizedBox(width: 10),
                      if (showDate)
                        Text(
                          commit.date,
                          style: mono.copyWith(color: muted),
                        ),
                      const SizedBox(width: 14),
                    ],
                  );

                  return RevisionHandle(
                    key: ValueKey(commit.id),
                    revision: point,
                    onDrop: widget.onDrop,
                    child: Material(
                      color: selected ? edge : base,
                      child: InkWell(
                        onTap: () => select(row),
                        onSecondaryTapUp: (event) =>
                            widget.onMenu(commit, event.globalPosition),
                        child: graph == null
                            ? Padding(
                                padding: const EdgeInsets.only(left: 12),
                                child: title,
                              )
                            : CommitGraph(
                                row: row,
                                geometry: graph,
                                scroll: horizontal,
                                head: commit.id == widget.repo.head,
                                selected: selected,
                                child: title,
                              ),
                      ),
                    ),
                  );
                },
              );

              return Stack(
                fit: StackFit.expand,
                children: [
                  GraphViewport(
                    geometry: graph,
                    controller: horizontal,
                    child: list,
                  ),
                  if (graph != null && rows.isNotEmpty) ...[
                    Positioned(
                      left: graph.width,
                      top: 0,
                      bottom: 0,
                      child: vertical,
                    ),
                    SplitHandle(
                      key: const ValueKey('graph-divider'),
                      axis: Axis.horizontal,
                      offset: graph.width,
                      onDrag: resizeGraph,
                      onEnd: saveGraphWidth,
                      onReset: toggleGraphFit,
                    ),
                  ],
                ],
              );
            },
          ),
        ),
      ],
    );
  }
}
