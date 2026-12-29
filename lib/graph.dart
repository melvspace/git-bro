import 'dart:math' as math;

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:headless/ui_kit.dart';

import 'repository.dart';

class GraphRow {
  const GraphRow({
    required this.commit,
    required this.lane,
    required this.before,
    required this.after,
  });

  const GraphRow.filtered(this.commit)
    : lane = 0,
      before = const [],
      after = const [];

  final Commit commit;
  final int lane;
  final List<String?> before, after;

  int get extent => math.max(lane + 1, math.max(before.length, after.length));
  bool get merge => commit.parents.length > 1;
  bool get hasBends => merge || before.indexOf(commit.id, lane + 1) >= 0;
}

// Each lane waits for its own parent. Parallel lanes meet at that parent,
// even when it appears on a later page. Vacancies never shift other lanes.
List<GraphRow> layout(
  List<Commit> history, {
  List<String?> initial = const [],
}) {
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

    for (final (index, parent) in commit.parents.indexed) {
      final slot = index == 0 ? lane : vacancy();

      if (slot == lanes.length) {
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
      ),
    );
    before = after;
  }

  return rows;
}

class GraphGeometry {
  const GraphGeometry._({
    required this.width,
    required this.contentWidth,
    required this.spacing,
    required this.minWidth,
    required this.maxWidth,
  });

  static const rowHeight = 28.0;
  static const margin = 20.0;
  static const titleGap = 8.0;
  static const authorThreshold = 460.0;

  factory GraphGeometry.fit(
    int lanes,
    double available, {
    double pixelRatio = 1,
    double? preferredWidth,
    bool fitAll = false,
  }) {
    // ScaleViewport already includes UI zoom in the pixel ratio. Snap the
    // pitch once, independently of the pane width and loaded history.
    final pitch = (28 * pixelRatio).round() / pixelRatio;
    final span = math.max(0, lanes - 1);
    final natural = 2 * margin + pitch * span;

    // Keep room for the subject, and for pinned commits on both edges.
    final maxWidth = available - math.min(144.0, available / 2);
    final minWidth = math.min(maxWidth, math.min(natural, 102.0));

    // Grow the column continuously. Rounding its width to whole lanes
    // would repeatedly hide and show metadata while resizing the window.
    final budget = math.max(
      available * 0.45,
      available - titleGap - authorThreshold,
    );
    final automatic = math.min(natural, budget);
    final requested = fitAll ? natural : preferredWidth ?? automatic;
    final width = requested.clamp(minWidth, maxWidth);

    // Only an explicit fit may shrink the pitch.
    final compact = fitAll && width < natural && span > 0;
    final spacing = compact ? math.max(0.0, width - 2 * margin) / span : pitch;

    return GraphGeometry._(
      width: width,
      contentWidth: fitAll ? width : natural,
      spacing: spacing,
      minWidth: minWidth,
      maxWidth: maxWidth,
    );
  }

  final double width, contentWidth, spacing, minWidth, maxWidth;

  double get maxOffset => math.max(0, contentWidth - width);
  double get titleStart => width + titleGap;
  double get gutter => math.min(34.0, width / 3);

  double center(int lane) => math.min(width / 2, margin) + spacing * lane;

  double left(double offset) => offset > 0 ? gutter : 0;
  double right(double offset) => offset < maxOffset ? width - gutter : width;

  bool isVisible(int lane, double offset) {
    final x = center(lane) - offset;

    return x >= left(offset) && x <= right(offset);
  }

  double reveal(int lane, double offset) {
    if (isVisible(lane, offset)) return offset;

    final inset = math.min(width / 2, margin + spacing);
    final x = center(lane);
    final target = x - offset < left(offset) ? inset : width - inset;

    return (x - target).clamp(0.0, maxOffset);
  }
}

// The scrollbar supplies one offset to the painters in the vertical list.
// The subjects, badges and row hit targets stay stationary.
class GraphViewport extends StatelessWidget {
  const GraphViewport({
    super.key,
    required this.geometry,
    required this.controller,
    required this.child,
  });

  final GraphGeometry? geometry;
  final ScrollController controller;
  final Widget child;

  bool _overGraph(Offset point) =>
      controller.hasClients && point.dx < controller.position.viewportDimension;

  void _pan(PointerSignalEvent event) {
    if (event is! PointerScrollEvent || !_overGraph(event.localPosition)) {
      return;
    }

    final delta = event.scrollDelta;
    final shift = HardwareKeyboard.instance.isShiftPressed;

    if (!shift && delta.dx.abs() <= delta.dy.abs()) return;

    GestureBinding.instance.pointerSignalResolver.register(event, (_) {
      controller.position.pointerScroll(shift ? delta.dy : delta.dx);
    });
  }

  @override
  Widget build(BuildContext context) {
    final graph = geometry;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: Listener(
            onPointerSignal: _pan,
            onPointerPanZoomUpdate: (event) {
              final delta = event.localPanDelta;

              if (_overGraph(event.localPosition) &&
                  delta.dx.abs() > delta.dy.abs()) {
                controller.position.pointerScroll(-delta.dx);
              }
            },
            child: child,
          ),
        ),
        if (graph != null && graph.maxOffset > 0)
          SizedBox(
            width: graph.width,
            height: 12,
            child: ScrollConfiguration(
              behavior: ScrollConfiguration.of(context).copyWith(
                scrollbars: false,
              ),
              child: Scrollbar(
                controller: controller,
                thumbVisibility: true,
                interactive: true,
                thickness: 8,
                child: SingleChildScrollView(
                  controller: controller,
                  scrollDirection: Axis.horizontal,
                  physics: const ClampingScrollPhysics(),
                  child: SizedBox(width: graph.contentWidth),
                ),
              ),
            ),
          ),
      ],
    );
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
    this.selected = false,
    this.scroll,
  });

  final GraphRow row;
  final GraphGeometry geometry;
  final bool head;
  final bool selected;
  final Widget child;
  final ScrollController? scroll;

  @override
  Widget build(BuildContext context) {
    final controller = scroll;

    if (controller == null || geometry.maxOffset == 0) return _buildAt(0);

    return ListenableBuilder(
      listenable: controller,
      builder: (_, _) => _buildAt(
        controller.hasClients
            ? controller.offset.clamp(0.0, geometry.maxOffset)
            : 0,
      ),
    );
  }

  Widget _buildAt(double offset) {
    final painter = GraphPainter(
      row: row,
      geometry: geometry,
      head: head,
      selected: selected,
      offset: offset,
    );
    final radius = painter.radius;

    return CustomPaint(
      painter: painter,
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (painter.showInitials)
            Positioned(
              left: painter.marker - radius + 1,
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
                    style: TextStyle(
                      color: Color.lerp(
                        Colors.white,
                        muted,
                        painter.pinProgress,
                      ),
                      fontSize: 10,
                      height: 1,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
            ),
          Padding(
            padding: EdgeInsets.only(left: geometry.titleStart),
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
    this.selected = false,
    this.offset = 0,
  });

  final GraphRow row;
  final GraphGeometry geometry;
  final bool head;
  final bool selected;
  final double offset;

  double get radius {
    final limit = row.merge ? 5.2 : 10.0;
    final fraction = row.merge ? 0.28 : 0.43;

    return (geometry.spacing * fraction).clamp(1.5, limit);
  }

  bool get showInitials => !row.merge && radius >= 8;

  late final double _laneX = geometry.center(row.lane) - offset;

  // Follow the lane through the track fade until it meets the pin position.
  double get marker {
    final inset = geometry.gutter / 2;

    return _laneX.clamp(inset, geometry.width - inset);
  }

  // Dim only as the lane travels past its pinned marker.
  late final double pinProgress = _opacity(
    ((_laneX - marker).abs() / GraphGeometry.margin).clamp(0.0, 1.0),
  );

  Color laneColor(int index) => chartColors[index % chartColors.length];

  // Use the same smoothstep for straight tracks and curved connectors.
  static double _opacity(double t) => t * t * (3 - 2 * t);

  static final _fadeMask = Paint()
    ..isAntiAlias = false
    ..blendMode = BlendMode.dstIn
    ..shader = LinearGradient(
      colors: [
        for (var i = 0; i <= 16; i++)
          Colors.black.withValues(alpha: _opacity(i / 16)),
      ],
    ).createShader(Offset.zero & const Size.square(1));

  @override
  void paint(Canvas canvas, Size size) {
    final middle = size.height / 2;
    final center = Offset(marker, middle);
    final color = Color.lerp(
      laneColor(row.lane),
      base,
      0.4 * pinProgress,
    )!;
    final pen = Paint()..color = color.withValues(alpha: 0.073);

    if (!selected) {
      canvas.drawRect(
        Rect.fromLTRB(
          center.dx,
          2,
          size.width,
          size.height - 2,
        ),
        pen,
      );
    }

    pen
      ..style = PaintingStyle.stroke
      ..strokeWidth = (geometry.spacing / 6).clamp(0.7, 2.0);

    // Extend strokes through the clip for fractional zoom, keeping them
    // inside this row so they cannot paint over a neighbour's drop outline.
    final tracks = Rect.fromLTRB(
      geometry.left(offset),
      0,
      geometry.right(offset),
      size.height,
    );
    final fade = math.min(24.0, tracks.width / 2);
    final lastX =
        geometry.center(row.extent - 1) - offset + pen.strokeWidth / 2;
    final fadeLeft = offset > 0 && lastX > tracks.left;
    final fadeRight =
        offset < geometry.maxOffset && lastX > tracks.right - fade;
    final fading = fade > 0 && (fadeLeft || fadeRight);

    // Only forks and joins need a layer, so overlapping paths fade as one.
    final mask = fading && row.hasBends;
    canvas.save();
    canvas.clipRect(tracks, doAntiAlias: false);

    if (mask) canvas.saveLayer(tracks, Paint());

    canvas.translate(-offset, 0);
    final node = Offset(geometry.center(row.lane), middle);
    const top = -1.0;
    final bottom = size.height + 1;

    void vertical(int lane, double start, double end) {
      final x = geometry.center(lane);
      final local = x - offset;

      if (local < tracks.left || local > tracks.right) return;

      final stroke = laneColor(lane);
      pen.color = stroke;

      if (fading && !mask) {
        final distance = math.min(
          fadeLeft ? local - tracks.left : fade,
          fadeRight ? tracks.right - local : fade,
        );

        if (distance < fade) {
          pen.color = stroke.withValues(alpha: _opacity(distance / fade));
        }
      }

      canvas.drawLine(
        Offset(x, start),
        Offset(x, end),
        pen,
      );
    }

    void connect(int lane, double end) {
      if (lane == row.lane) {
        vertical(lane, middle, end);

        return;
      }

      final x = geometry.center(lane);
      pen.color = laneColor(lane);
      final bend = math.min(9.0, (x - node.dx).abs() * 0.48);
      final path = Path()
        ..moveTo(node.dx, middle)
        ..lineTo(x + (node.dx - x).sign * bend, middle)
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

      vertical(i, top, bottom);
    }

    for (var i = row.extent - 1; i >= 0; i--) {
      final from = row.before.elementAtOrNull(i);

      if (from != null && from != row.commit.id) continue;

      if (from != null) connect(i, top);
      if (row.after.elementAtOrNull(i) != null) connect(i, bottom);
    }

    if (mask) {
      void fadeEdge(double edge, double width) {
        canvas.save();
        canvas.translate(edge + offset, 0);
        canvas.scale(width, 1);
        // Extend the clamped transparent end beyond the clip. Otherwise a
        // fractional last pixel can retain part of the unmasked stroke.
        canvas.drawRect(
          Rect.fromLTRB(
            -1,
            top,
            1,
            bottom,
          ),
          _fadeMask,
        );
        canvas.restore();
      }

      if (fadeLeft) fadeEdge(tracks.left, fade);
      if (fadeRight) fadeEdge(tracks.right, -fade);

      canvas.restore();
    }

    canvas.restore();

    if (head) {
      final ring = radius + math.min(2.4, geometry.spacing * 0.16);
      pen
        ..style = PaintingStyle.fill
        ..color = base;
      canvas.drawCircle(
        center,
        ring,
        pen,
      );
      pen
        ..style = PaintingStyle.stroke
        ..strokeWidth = (geometry.spacing / 6).clamp(0.8, 1.6)
        ..color = green;
      canvas.drawCircle(
        center,
        ring,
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
      oldDelegate.selected != selected ||
      oldDelegate.offset != offset ||
      oldDelegate.geometry.spacing != geometry.spacing ||
      oldDelegate.geometry.width != geometry.width ||
      oldDelegate.geometry.contentWidth != geometry.contentWidth;
}
