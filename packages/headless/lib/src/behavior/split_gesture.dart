import 'package:flutter/gestures.dart';
import 'package:flutter/widgets.dart';

class SplitGesture extends StatefulWidget {
  const SplitGesture({
    super.key,
    required this.axis,
    required this.onDrag,
    required this.onReset,
    required this.builder,
    this.onEnd,
  });

  final Axis axis;
  final Widget Function(BuildContext, bool) builder;
  final ValueChanged<double> onDrag;
  final VoidCallback onReset;
  final VoidCallback? onEnd;

  @override
  State<SplitGesture> createState() => _SplitGestureState();
}

class _SplitGestureState extends State<SplitGesture> {
  bool hover = false;

  @override
  Widget build(BuildContext context) {
    final horizontal = widget.axis == Axis.horizontal;

    return MouseRegion(
      cursor: horizontal
          ? SystemMouseCursors.resizeColumn
          : SystemMouseCursors.resizeRow,
      onEnter: (_) => setState(() => hover = true),
      onExit: (_) => setState(() => hover = false),
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        dragStartBehavior: DragStartBehavior.down,
        onDoubleTap: widget.onReset,
        onPanEnd: (_) => widget.onEnd?.call(),
        onPanUpdate: (event) =>
            widget.onDrag(horizontal ? event.delta.dx : event.delta.dy),
        child: widget.builder(context, hover),
      ),
    );
  }
}
