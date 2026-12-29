import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:headless/ui_kit.dart';

import 'repository.dart';

class GraphRow {
  const GraphRow({
    required this.commit,
    required this.lane,
    required this.before,
    required this.after,
    this.joins = const [],
  });

  const GraphRow.filtered(this.commit)
    : lane = 0,
      before = const [],
      after = const [],
      joins = const [];

  final Commit commit;
  final int lane;
  final List<String?> before, after;
  final List<int> joins;

  int get extent => math.max(lane + 1, math.max(before.length, after.length));
  bool get merge => commit.parents.length > 1;
}

// A slot carries the ID of the ancestor it is waiting for. Freeing a slot
// never shifts its neighbours. Keep separate paths to a common ancestor in
// the first six lanes, then share a track on unusually wide merges.
List<GraphRow> layout(
  List<Commit> history, {
  List<String?> initial = const [],
}) {
  const separateLanes = 6;
  final lanes = [...initial];
  final rows = <GraphRow>[];
  var before = initial;

  int vacancy() {
    final free = lanes.indexOf(null);

    return free < 0 ? lanes.length : free;
  }

  for (final commit in history) {
    final incoming = lanes.indexOf(commit.id);
    final lane = incoming < 0 ? vacancy() : incoming;

    for (var i = 0; i < lanes.length; i++) {
      if (lanes[i] == commit.id) lanes[i] = null;
    }

    List<int>? joins;

    for (final (index, parent) in commit.parents.indexed) {
      final slot = index == 0 ? lane : vacancy();
      final existing = lanes.indexOf(parent);

      if (slot >= separateLanes && existing >= 0) {
        (joins ??= []).add(existing);
      } else if (slot == lanes.length) {
        lanes.add(parent);
      } else {
        lanes[slot] = parent;
      }
    }

    while (lanes.isNotEmpty && lanes.last == null) {
      lanes.removeLast();
    }

    final after = [...lanes];
    rows.add(
      GraphRow(
        commit: commit,
        lane: lane,
        before: before,
        after: after,
        joins: joins ?? const [],
      ),
    );
    before = after;
  }

  return rows;
}

class GraphGeometry {
  const GraphGeometry._(this.width, this.spacing);

  factory GraphGeometry.fit(
    int lanes,
    double available, {
    double pixelRatio = 1,
  }) {
    const pitch = 28.0;
    final span = math.max(0, lanes - 1);
    final budget = math.min(272.0, available * 0.30);
    final width = math.min(40.0 + pitch * span, budget);
    final step = span == 0 ? pitch : math.max(0.0, width - 40) / span;
    final pixels = step * pixelRatio;
    final spacing = pixels < 1 ? step : pixels.floor() / pixelRatio;

    return GraphGeometry._(width, spacing);
  }

  final double width, spacing;

  double center(int lane) => math.min(width / 2, 20.0) + spacing * lane;

  double radius(GraphRow row, {required bool head}) {
    final limit = row.merge ? 6.2 : 12.0;
    final gap = head ? 6.0 : 3.0;

    return (spacing - gap).clamp(3.0, limit);
  }
}

final _wordBreaks = RegExp(r'\s+');

String authorInitials(String author) {
  final name = author.trim();

  if (name.isEmpty) return '?';

  final parts = name.split(_wordBreaks);
  final first = parts.first.characters.first;
  final last = parts.length == 1 ? '' : parts.last.characters.first;

  return '$first$last'.toUpperCase().characters.take(2).toString();
}

class CommitGraph extends StatelessWidget {
  const CommitGraph({
    super.key,
    required this.row,
    required this.geometry,
    required this.head,
    required this.child,
  });

  final GraphRow row;
  final GraphGeometry geometry;
  final bool head;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final painter = GraphPainter(
      row: row,
      geometry: geometry,
      head: head,
    );
    final radius = painter.radius;
    final center = geometry.center(row.lane);

    return CustomPaint(
      painter: painter,
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (painter.showInitials)
            Positioned(
              left: center - radius + 1,
              width: 2 * (radius - 1),
              top: 0,
              bottom: 0,
              child: Center(
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    authorInitials(row.commit.author),
                    semanticsLabel: row.commit.author,
                    maxLines: 1,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 10,
                      height: 1,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
            ),
          Padding(
            padding: EdgeInsets.only(left: geometry.width),
            child: child,
          ),
        ],
      ),
    );
  }
}

class GraphPainter extends CustomPainter {
  GraphPainter({
    required this.row,
    required this.geometry,
    required this.head,
  }) : radius = geometry.radius(row, head: head);

  final GraphRow row;
  final GraphGeometry geometry;
  final bool head;
  final double radius;

  bool get showInitials => !row.merge && radius >= 8;

  Color laneColor(int index) => chartColors[index % chartColors.length];

  @override
  void paint(Canvas canvas, Size size) {
    final middle = size.height / 2;
    final center = Offset(geometry.center(row.lane), middle);
    final color = laneColor(row.lane);
    final pen = Paint()..color = color.withValues(alpha: 0.073);
    canvas.drawRect(
      Rect.fromLTRB(
        center.dx,
        4,
        size.width,
        size.height - 4,
      ),
      pen,
    );
    pen
      ..style = PaintingStyle.stroke
      ..strokeWidth = geometry.spacing < 9 ? 1.5 : 2;

    // Extend strokes through the clip for fractional zoom, keeping them
    // inside this row so they cannot paint over a neighbour's drop outline.
    canvas.save();
    canvas.clipRect(Offset.zero & size, doAntiAlias: false);
    const top = -1.0;
    final bottom = size.height + 1;

    void connect(int lane, double end) {
      final x = geometry.center(lane);
      pen.color = laneColor(lane);

      if (lane == row.lane) {
        canvas.drawLine(
          center,
          Offset(x, end),
          pen,
        );

        return;
      }

      final bend = math.min(9.0, (x - center.dx).abs() * 0.48);
      final path = Path()
        ..moveTo(center.dx, middle)
        ..lineTo(x + (center.dx - x).sign * bend, middle)
        ..quadraticBezierTo(
          x,
          middle,
          x,
          middle + (end - middle).sign * bend,
        )
        ..lineTo(x, end);
      canvas.drawPath(path, pen);
    }

    for (final (i, pending) in row.before.indexed) {
      if (pending == null || pending == row.commit.id) continue;

      final x = geometry.center(i);
      pen.color = laneColor(i);
      canvas.drawLine(
        Offset(x, top),
        Offset(x, bottom),
        pen,
      );
    }

    for (var i = row.extent - 1; i >= 0; i--) {
      final from = row.before.elementAtOrNull(i);

      if (from != null && from != row.commit.id) continue;

      if (from != null) connect(i, top);
      if (row.after.elementAtOrNull(i) != null) connect(i, bottom);
    }

    for (final lane in row.joins) {
      connect(lane, bottom);
    }

    canvas.restore();

    if (head) {
      pen
        ..style = PaintingStyle.fill
        ..color = base;
      canvas.drawCircle(
        center,
        radius + 3.3,
        pen,
      );
      pen
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.8
        ..color = green;
      canvas.drawCircle(
        center,
        radius + 3.3,
        pen,
      );
    }

    pen
      ..style = PaintingStyle.fill
      ..color = showInitials
          ? Color.lerp(
              base,
              color,
              0.61,
            )!
          : color;
    canvas.drawCircle(
      center,
      radius,
      pen,
    );

    if (showInitials) {
      pen
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1
        ..color = color;
      canvas.drawCircle(
        center,
        radius - 0.5,
        pen,
      );
    }
  }

  @override
  bool shouldRepaint(GraphPainter oldDelegate) =>
      oldDelegate.row != row ||
      oldDelegate.head != head ||
      oldDelegate.geometry.spacing != geometry.spacing ||
      oldDelegate.geometry.width != geometry.width ||
      oldDelegate.radius != radius;
}
