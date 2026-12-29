import 'package:flutter/material.dart';

import '../behavior/split_gesture.dart';
import '../ui_kit/tokens.dart';

class SplitHandle extends StatelessWidget {
  const SplitHandle({
    super.key,
    required this.axis,
    required this.onDrag,
    required this.onReset,
    this.onEnd,
  });

  final Axis axis;
  final ValueChanged<double> onDrag;
  final VoidCallback onReset;
  final VoidCallback? onEnd;

  @override
  Widget build(BuildContext context) {
    final horizontal = axis == Axis.horizontal;

    return SplitGesture(
      axis: axis,
      onDrag: onDrag,
      onReset: onReset,
      onEnd: onEnd,
      builder: (_, hover) => SizedBox(
        width: horizontal ? 7 : double.infinity,
        height: horizontal ? double.infinity : 7,
        child: Center(
          child: Container(
            color: hover ? accent : edge,
            width: horizontal ? 1 : double.infinity,
            height: horizontal ? double.infinity : 1,
          ),
        ),
      ),
    );
  }
}
