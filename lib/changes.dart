import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:path/path.dart' as p;

import 'repository.dart';
import 'style.dart';

typedef FileDrag = ({WorkingTree tree, List<Change> files});

class ChangePanes extends StatefulWidget {
  const ChangePanes({
    super.key,
    required this.tree,
    this.initialRatio = 0.55,
    this.onResize,
    required this.onView,
    required this.onMove,
  });

  final WorkingTree tree;
  final double initialRatio;
  final ValueChanged<double>? onResize;
  final ValueChanged<Change> onView;
  final ValueChanged<List<Change>> onMove;

  @override
  State<ChangePanes> createState() => _ChangePanesState();
}

class _ChangePanesState extends State<ChangePanes> {
  late double ratio = widget.initialRatio;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (_, box) {
      final height = (box.maxHeight - 7).clamp(152.0, double.infinity);
      final min = (height / 2).clamp(0.0, 76.0);
      final top = (height * ratio).clamp(min, height - min);

      Widget pane(bool staged) => _ChangePane(
        tree: widget.tree,
        staged: staged,
        onView: widget.onView,
        onMove: widget.onMove,
      );

      final panes = Column(
        children: [
          SizedBox(height: top, child: pane(false)),
          SplitHandle(
            axis: Axis.vertical,
            onDrag: (delta) {
              if (height <= 2 * min) return;

              setState(() {
                ratio = (top + delta).clamp(min, height - min) / height;
              });
            },
            onEnd: () => widget.onResize?.call(ratio),
            onReset: () {
              setState(() => ratio = 0.55);
              widget.onResize?.call(ratio);
            },
          ),
          Expanded(child: pane(true)),
        ],
      );

      if (box.maxHeight < 159) {
        return SingleChildScrollView(
          child: SizedBox(height: 159, child: panes),
        );
      }

      return panes;
    },
  );
}

class _ChangePane extends StatefulWidget {
  const _ChangePane({
    required this.tree,
    required this.staged,
    required this.onView,
    required this.onMove,
  });

  final WorkingTree tree;
  List<Change> get files => staged ? tree.staged : tree.unstaged;
  final bool staged;
  final ValueChanged<Change> onView;
  final ValueChanged<List<Change>> onMove;

  @override
  State<_ChangePane> createState() => _ChangePaneState();
}

class _ChangePaneState extends State<_ChangePane> {
  final selected = <Change>{};
  int? anchor;

  String get verb => widget.staged ? 'Unstage' : 'Stage';

  @override
  void didUpdateWidget(_ChangePane oldWidget) {
    super.didUpdateWidget(oldWidget);

    if (widget.files != oldWidget.files) {
      anchor = null;

      if (selected.isNotEmpty) {
        final valid = widget.files.where(selected.contains).toSet();
        selected.retainAll(valid);
      }
    }
  }

  void select(int index) {
    final keyboard = HardwareKeyboard.instance;
    final file = widget.files[index];

    if (keyboard.isShiftPressed && anchor != null) {
      final first = index < anchor! ? index : anchor!;
      final last = index > anchor! ? index : anchor!;

      setState(() {
        selected
          ..clear()
          ..addAll(widget.files.getRange(first, last + 1));
      });

      return;
    }

    anchor = index;

    if (keyboard.isControlPressed || keyboard.isMetaPressed) {
      setState(() {
        if (!selected.add(file)) selected.remove(file);
      });

      return;
    }

    if (selected.isNotEmpty) setState(selected.clear);

    widget.onView(file);
  }

  Widget fileRow(int index, List<Change> selection) {
    final file = widget.files[index];
    final chosen = selected.contains(file);
    final files = chosen ? selection : [file];
    final directory = p.posix.dirname(file.path);
    final color = switch (file.status) {
      'D' || 'U' => accent,
      'A' || '?' => green,
      _ => blue,
    };

    final row = Material(
      color: chosen ? edge : panel,
      child: InkWell(
        onTap: () => select(index),
        child: Row(
          children: [
            SizedBox(
              width: 34,
              child: Center(
                child: Text(
                  file.status,
                  style: mono.copyWith(
                    color: color,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            ),
            Expanded(
              child: Tooltip(
                message: file.path,
                child: Row(
                  children: [
                    Flexible(
                      flex: 2,
                      child: Text(
                        p.posix.basename(file.path),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    if (directory != '.') ...[
                      const SizedBox(width: 8),
                      Flexible(
                        child: Text(
                          directory,
                          style: const TextStyle(fontSize: 11, color: muted),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
            IconButton(
              tooltip: file.status == 'U' ? 'Stage resolution' : '$verb file',
              onPressed: () => widget.onMove([file]),
              icon: Icon(widget.staged ? Icons.remove : Icons.add, size: 17),
            ),
          ],
        ),
      ),
    );

    if (file.status == 'U') return row;

    return Draggable<FileDrag>(
      data: (tree: widget.tree, files: files),
      maxSimultaneousDrags: 1,
      feedback: DragLabel(
        text: files.length == 1
            ? p.posix.basename(file.path)
            : '${files.length} files',
        icon: Icons.description_outlined,
      ),
      childWhenDragging: Opacity(opacity: 0.35, child: row),
      child: row,
    );
  }

  @override
  Widget build(BuildContext context) {
    final files = widget.files;
    final selection = selected.toList();
    final count = selection.length;
    final title = widget.staged ? 'Staged' : 'Unstaged';

    return DragTarget<FileDrag>(
      onWillAcceptWithDetails: (event) =>
          event.data.tree == widget.tree &&
          event.data.files.isNotEmpty &&
          event.data.files.first.staged != widget.staged &&
          event.data.files.every((c) => c.status != 'U'),
      onAcceptWithDetails: (event) => widget.onMove(event.data.files),
      builder: (_, candidates, _) {
        final hover = candidates.isNotEmpty;

        return DecoratedBox(
          position: DecorationPosition.foreground,
          decoration: BoxDecoration(
            border: hover ? Border.all(color: accent, width: 2) : null,
            color: hover ? accent.withValues(alpha: 0.07) : null,
          ),
          child: Column(
            children: [
              Container(
                height: 36,
                color: raised,
                padding: const EdgeInsets.only(left: 12, right: 4),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        hover ? 'Drop to ${verb.toLowerCase()}' : title,
                        style: const TextStyle(fontWeight: FontWeight.w600),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    if (count > 0)
                      IconButton(
                        tooltip: 'Clear selection',
                        onPressed: () => setState(selected.clear),
                        icon: const Icon(Icons.close, size: 14),
                      )
                    else
                      Text(
                        '${files.length}',
                        style: mono.copyWith(color: muted),
                      ),
                    if (files.isNotEmpty && !widget.tree.hasConflicts)
                      TextButton(
                        onPressed: () =>
                            widget.onMove(count > 0 ? selection : files),
                        child: Text(count > 0 ? '$verb $count' : '$verb all'),
                      ),
                  ],
                ),
              ),
              Expanded(
                child: files.isEmpty
                    ? Center(
                        child: Text(
                          widget.staged
                              ? 'Drop files here to stage'
                              : widget.tree.count == 0
                              ? 'Working tree clean'
                              : 'No unstaged changes',
                          style: const TextStyle(fontSize: 12, color: muted),
                        ),
                      )
                    : ListView.builder(
                        key: PageStorageKey(title),
                        primary: false,
                        itemExtent: 30,
                        itemBuilder: (_, i) => fileRow(i, selection),
                        itemCount: files.length,
                      ),
              ),
            ],
          ),
        );
      },
    );
  }
}
