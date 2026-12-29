import 'dart:math' as math;

import 'package:flutter/widgets.dart';

/// Keep an already visible item in a fixed-extent list in view as it shrinks.
class KeepVisiblePhysics extends ScrollPhysics {
  const KeepVisiblePhysics({
    required this.index,
    required this.itemExtent,
    super.parent,
  });

  final ValueGetter<int> index;
  final double itemExtent;

  @override
  KeepVisiblePhysics applyTo(ScrollPhysics? ancestor) => KeepVisiblePhysics(
    index: index,
    itemExtent: itemExtent,
    parent: buildParent(ancestor),
  );

  @override
  double adjustPositionForNewDimensions({
    required ScrollMetrics oldPosition,
    required ScrollMetrics newPosition,
    required bool isScrolling,
    required double velocity,
  }) {
    final offset = super.adjustPositionForNewDimensions(
      oldPosition: oldPosition,
      newPosition: newPosition,
      isScrolling: isScrolling,
      velocity: velocity,
    );
    final extent = newPosition.viewportDimension;

    if (isScrolling || extent >= oldPosition.viewportDimension) return offset;

    final start = index() * itemExtent;
    final end = start + itemExtent;
    final before = newPosition.pixels;

    if (start < before || end > before + oldPosition.viewportDimension) {
      return offset;
    }

    final target = math.min(start, end - extent);

    return math
        .max(offset, target)
        .clamp(
          newPosition.minScrollExtent,
          newPosition.maxScrollExtent,
        );
  }
}
