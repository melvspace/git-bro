import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

typedef MenuRenderer<T> = Widget Function(
  BuildContext context,
  T entry,
  bool active,
);

Offset belowWidget(BuildContext context) {
  final box = context.findRenderObject()! as RenderBox;

  return box.localToGlobal(Offset(0, box.size.height));
}

Future<T?> showAnchoredMenu<T extends Object>({
  required BuildContext context,
  required Offset position,
  required List<T> entries,
  required bool Function(T) enabled,
  required MenuRenderer<T> render,
  required Widget Function(BuildContext, Widget) frame,
  required double width,
}) {
  final navigator = Navigator.of(context);
  final overlay = navigator.overlay!.context.findRenderObject()! as RenderBox;

  return navigator.push(
    _MenuRoute<T>(
      anchor: overlay.globalToLocal(position),
      width: width,
      child: _Choices<T>(
        entries: entries,
        enabled: enabled,
        render: render,
        frame: frame,
      ),
    ),
  );
}

class _MenuRoute<T> extends PopupRoute<T> {
  _MenuRoute({required this.anchor, required this.width, required this.child});

  final Offset anchor;
  final double width;
  final Widget child;

  @override
  Color? get barrierColor => null;

  @override
  String get barrierLabel => 'Dismiss menu';

  @override
  bool get barrierDismissible => true;

  @override
  Duration get transitionDuration => const Duration(milliseconds: 85);

  @override
  Duration get reverseTransitionDuration => Duration.zero;

  @override
  Widget buildPage(
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
  ) => CustomSingleChildLayout(
    delegate: _MenuPosition(anchor, width),
    child: FadeTransition(opacity: animation, child: child),
  );
}

class _MenuPosition extends SingleChildLayoutDelegate {
  const _MenuPosition(this.anchor, this.width);

  final Offset anchor;
  final double width;
  static const margin = 8.0;

  @override
  BoxConstraints getConstraintsForChild(BoxConstraints constraints) =>
      BoxConstraints.tightFor(
        width: math.min(width, math.max(0, constraints.maxWidth - 2 * margin)),
      ).enforce(
        BoxConstraints(
          maxHeight: math.max(0, constraints.maxHeight - 2 * margin),
        ),
      );

  @override
  Offset getPositionForChild(Size size, Size childSize) {
    double place(double origin, double extent, double viewport) {
      final end = math.max(margin, viewport - extent - margin);
      final preferred = origin + 3;
      final opposite = origin - extent - 3;

      if (preferred <= end) return math.max(preferred, margin);

      return opposite >= margin ? math.min(opposite, end) : end;
    }

    return Offset(
      place(
        anchor.dx,
        childSize.width,
        size.width,
      ),
      place(
        anchor.dy,
        childSize.height,
        size.height,
      ),
    );
  }

  @override
  bool shouldRelayout(_MenuPosition old) =>
      anchor != old.anchor || width != old.width;
}

class _Choices<T extends Object> extends StatefulWidget {
  const _Choices({
    required this.entries,
    required this.enabled,
    required this.render,
    required this.frame,
  });

  final List<T> entries;
  final bool Function(T) enabled;
  final MenuRenderer<T> render;
  final Widget Function(BuildContext, Widget) frame;

  @override
  State<_Choices<T>> createState() => _ChoicesState<T>();
}

class _ChoicesState<T extends Object> extends State<_Choices<T>> {
  late final keys = List.generate(widget.entries.length, (_) => GlobalKey());
  int active = -1;

  void move(int direction, {bool edge = false}) {
    final length = widget.entries.length;
    var index = edge || active == -1 ? (direction > 0 ? -1 : 0) : active;

    for (var i = 0; i < length; i++) {
      index = (index + direction) % length;

      if (!widget.enabled(widget.entries[index])) continue;

      setState(() => active = index);
      Scrollable.ensureVisible(keys[index].currentContext!, alignment: 0.5);

      return;
    }
  }

  KeyEventResult handleKey(FocusNode _, KeyEvent event) {
    if (event is KeyUpEvent) return KeyEventResult.ignored;

    switch (event.logicalKey) {
      case LogicalKeyboardKey.escape:
        Navigator.pop(context);
      case LogicalKeyboardKey.arrowDown:
        move(1);
      case LogicalKeyboardKey.arrowUp:
        move(-1);
      case LogicalKeyboardKey.home:
        move(1, edge: true);
      case LogicalKeyboardKey.end:
        move(-1, edge: true);
      case LogicalKeyboardKey.tab:
        move(HardwareKeyboard.instance.isShiftPressed ? -1 : 1);
      case LogicalKeyboardKey.enter:
      case LogicalKeyboardKey.numpadEnter:
      case LogicalKeyboardKey.space:
        if (active >= 0) Navigator.pop(context, widget.entries[active]);
      default:
        return KeyEventResult.ignored;
    }

    return KeyEventResult.handled;
  }

  Widget choice(int index) {
    final entry = widget.entries[index];
    final enabled = widget.enabled(entry);

    return Semantics(
      key: keys[index],
      button: true,
      enabled: enabled,
      focused: active == index,
      child: MouseRegion(
        cursor: enabled ? SystemMouseCursors.click : SystemMouseCursors.basic,
        onHover: (_) {
          if (enabled && active != index) setState(() => active = index);
        },
        onExit: (_) {
          if (active == index) setState(() => active = -1);
        },
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: enabled ? () => Navigator.pop(context, entry) : null,
          child: widget.render(
            context,
            entry,
            active == index,
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Focus(
    autofocus: true,
    onKeyEvent: handleKey,
    child: widget.frame(
      context,
      Column(
        mainAxisSize: MainAxisSize.min,
        children: [for (var i = 0; i < widget.entries.length; i++) choice(i)],
      ),
    ),
  );
}
