import 'package:flutter/material.dart';

import '../ui_kit/tokens.dart';

class DragRegion extends StatefulWidget {
  const DragRegion({super.key, required this.child});

  final Widget child;

  @override
  State<DragRegion> createState() => _DragRegionState();
}

class _DragRegionState extends State<DragRegion> {
  bool dragging = false;

  void update(bool value) {
    if (mounted && dragging != value) setState(() => dragging = value);
  }

  @override
  Widget build(BuildContext context) =>
      TooltipVisibility(visible: !dragging, child: widget.child);
}

class DragSource<T extends Object> extends StatelessWidget {
  const DragSource({
    super.key,
    required this.data,
    required this.feedback,
    required this.child,
  });

  final T data;
  final Widget feedback, child;

  @override
  Widget build(BuildContext context) {
    final region = context.findAncestorStateOfType<_DragRegionState>();

    return Draggable<T>(
      data: data,
      maxSimultaneousDrags: 1,
      dragAnchorStrategy: pointerDragAnchorStrategy,
      onDragStarted: () {
        Tooltip.dismissAllToolTips();
        region?.update(true);
      },
      onDragCompleted: () => region?.update(false),
      onDraggableCanceled: (_, _) => region?.update(false),
      feedback: Transform.translate(
        offset: const Offset(12, 22),
        child: feedback,
      ),
      childWhenDragging: Opacity(opacity: 0.4, child: child),
      child: child,
    );
  }
}

class DropSurface<T extends Object> extends StatefulWidget {
  const DropSurface({
    super.key,
    required this.accepts,
    required this.onDrop,
    required this.child,
  });

  final bool Function(T) accepts;
  final ValueChanged<DragTargetDetails<T>> onDrop;
  final Widget child;

  @override
  State<DropSurface<T>> createState() => _DropSurfaceState<T>();
}

class _DropSurfaceState<T extends Object> extends State<DropSurface<T>> {
  _DropSurfaceState<T>? nested;
  _DropSurfaceState<T>? parent;

  void leave() {
    final outer = parent;

    if (outer != null && outer.mounted && outer.nested == this) {
      outer.setState(() => outer.nested = null);
    }

    parent = null;
  }

  @override
  Widget build(BuildContext context) => DragTarget<T>(
    onWillAcceptWithDetails: (event) {
      if (!widget.accepts(event.data)) return false;

      // A badge receives the drop, but its enclosing row owns the outline.
      final outer = context.findAncestorStateOfType<_DropSurfaceState<T>>();
      parent = outer;
      outer?.setState(() => outer.nested = this);

      return true;
    },
    onLeave: (_) => leave(),
    onAcceptWithDetails: (event) {
      leave();
      widget.onDrop(event);
    },
    builder: (_, candidates, _) {
      final active = candidates.isNotEmpty || nested != null;

      return DecoratedBox(
        position: DecorationPosition.foreground,
        decoration: BoxDecoration(
          borderRadius: parent == null ? null : BorderRadius.circular(4),
          border: active && parent == null
              ? Border.all(color: accent, width: 1.5)
              : null,
          color: active
              ? accent.withValues(alpha: parent == null ? 0.09 : 0.18)
              : null,
        ),
        child: widget.child,
      );
    },
  );
}
