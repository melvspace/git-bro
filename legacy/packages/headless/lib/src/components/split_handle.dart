import 'package:flutter/material.dart';

import '../behavior/split_gesture.dart';
import '../ui_kit/tokens.dart';

class SplitHandle extends StatelessWidget {
  const SplitHandle({
    super.key,
    required this.axis,
    required this.offset,
    required this.onDrag,
    required this.onReset,
    this.onEnd,
  });

  final Axis axis;
  final double offset;
  final ValueChanged<double> onDrag;
  final VoidCallback onReset;
  final VoidCallback? onEnd;

  @override
  Widget build(BuildContext context) {
    final horizontal = axis == Axis.horizontal;

    const hitWidth = 9.0;
    final start = offset - (hitWidth - 1) / 2;

    return Positioned(
      left: horizontal ? start : 0,
      right: horizontal ? null : 0,
      top: horizontal ? 0 : start,
      bottom: horizontal ? 0 : null,
      width: horizontal ? hitWidth : null,
      height: horizontal ? null : hitWidth,
      child: SplitGesture(
        axis: axis,
        onDrag: onDrag,
        onReset: onReset,
        onEnd: onEnd,
        builder: (_, hover) => Center(
          child: Container(
            color: hover ? accent : Colors.transparent,
            width: horizontal ? 1 : double.infinity,
            height: horizontal ? double.infinity : 1,
          ),
        ),
      ),
    );
  }
}
