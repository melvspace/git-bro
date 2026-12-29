import 'package:flutter/material.dart';

import 'style.dart';

typedef DiffRow = ({int? left, int? right});

List<DiffRow> splitRows(List<String> lines, int start) {
  final rows = <DiffRow>[];
  var i = start;

  while (i < lines.length) {
    if (!lines[i].startsWith('-') && !lines[i].startsWith('+')) {
      rows.add((left: i, right: i));
      i++;
      continue;
    }

    final removed = i;

    while (i < lines.length && lines[i].startsWith('-')) {
      i++;
    }

    final added = i;

    while (i < lines.length && lines[i].startsWith('+')) {
      i++;
    }

    for (var j = 0; removed + j < added || added + j < i; j++) {
      rows.add((
        left: removed + j < added ? removed + j : null,
        right: added + j < i ? added + j : null,
      ));
    }
  }

  return rows;
}

class DiffView extends StatefulWidget {
  const DiffView({
    super.key,
    required this.path,
    required this.diff,
    this.partial = false,
  });

  final String path, diff;
  final bool partial;

  @override
  State<DiffView> createState() => _DiffViewState();
}

class _DiffViewState extends State<DiffView> {
  final selected = <int>{};
  bool split = false;
  late final lines = widget.diff.split('\n');
  late final start = lines.indexWhere((s) => s.startsWith('@@ '));
  late final rows = splitRows(lines, start < 0 ? 0 : start);
  late final selectable =
      widget.partial &&
      start >= 0 &&
      !widget.diff.contains('\\ No newline') &&
      !widget.diff.contains('\uFFFD');

  Widget line(int? index) {
    if (index == null) return const SizedBox.shrink();

    final text = lines[index];
    final change =
        start >= 0 &&
        index > start &&
        (text.startsWith('+') || text.startsWith('-'));
    final color = change
        ? (text.startsWith('+') ? green : accent)
        : text.startsWith('@@')
        ? blue
        : ink;
    final checked = selected.contains(index);

    return Material(
      color: checked
          ? edge
          : color == ink
          ? base
          : color.withValues(alpha: 0.08),
      child: InkWell(
        onTap: !selectable || !change
            ? null
            : () => setState(() {
                if (!selected.add(index)) selected.remove(index);
              }),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 3, horizontal: 8),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (selectable)
                SizedBox(
                  width: 24,
                  child: change
                      ? Icon(
                          checked
                              ? Icons.check_box
                              : Icons.check_box_outline_blank,
                          size: 15,
                          color: color,
                        )
                      : null,
                ),
              Expanded(
                child: Text(text, style: mono.copyWith(color: color)),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Dialog(
    insetPadding: const EdgeInsets.all(24),
    child: Column(
      children: [
        Row(
          children: [
            const SizedBox(width: 16),
            Expanded(child: Text(widget.path, overflow: TextOverflow.ellipsis)),
            action(
              split ? 'Unified' : 'Side by side',
              Icons.view_column_outlined,
              () => setState(() => split = !split),
            ),
            IconButton(
              onPressed: () => Navigator.pop(context),
              icon: const Icon(Icons.close),
            ),
          ],
        ),
        divider,
        Expanded(
          child: widget.diff.isEmpty
              ? const Center(child: Text('No textual changes'))
              : SelectionArea(
                  child: ListView.builder(
                    key: ValueKey(split),
                    itemCount: split ? rows.length : lines.length,
                    itemBuilder: (_, i) {
                      if (!split) return line(i);

                      final row = rows[i];

                      return Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(child: line(row.left)),
                          const SizedBox(width: 1),
                          Expanded(child: line(row.right)),
                        ],
                      );
                    },
                  ),
                ),
        ),
        if (selectable)
          Padding(
            padding: const EdgeInsets.all(10),
            child: FilledButton(
              onPressed: selected.isEmpty
                  ? null
                  : () => Navigator.pop(context, selected),
              child: Text('Stage selected lines (${selected.length})'),
            ),
          ),
      ],
    ),
  );
}
