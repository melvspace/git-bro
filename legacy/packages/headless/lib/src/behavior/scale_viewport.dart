import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

class ScaleViewport extends StatefulWidget {
  const ScaleViewport({
    super.key,
    required this.child,
    required this.factor,
    required this.onStep,
    required this.onReset,
  }) : assert(factor > 0);

  final double factor;
  final ValueChanged<int> onStep;
  final VoidCallback onReset;

  final Widget child;

  @override
  State<ScaleViewport> createState() => _ScaleViewportState();
}

class _ScaleViewportState extends State<ScaleViewport> {
  bool get modified {
    final keys = HardwareKeyboard.instance;

    return !keys.isAltPressed &&
        (keys.isControlPressed ||
            (defaultTargetPlatform == TargetPlatform.macOS &&
                keys.isMetaPressed));
  }

  @override
  void initState() {
    super.initState();
    FocusManager.instance.addEarlyKeyEventHandler(onKey);
  }

  @override
  void dispose() {
    FocusManager.instance.removeEarlyKeyEventHandler(onKey);
    super.dispose();
  }

  KeyEventResult onKey(KeyEvent event) {
    if (!modified || event is KeyUpEvent) return KeyEventResult.ignored;

    switch (event.logicalKey) {
      case LogicalKeyboardKey.equal:
      case LogicalKeyboardKey.add:
      case LogicalKeyboardKey.numpadAdd:
        widget.onStep(1);
      case LogicalKeyboardKey.minus:
      case LogicalKeyboardKey.numpadSubtract:
        widget.onStep(-1);
      case LogicalKeyboardKey.digit0:
      case LogicalKeyboardKey.numpad0:
        widget.onReset();
      default:
        return KeyEventResult.ignored;
    }

    return KeyEventResult.handled;
  }

  void onWheel(PointerSignalEvent event) {
    if (!modified ||
        event is! PointerScrollEvent ||
        event.scrollDelta.dy == 0) {
      return;
    }

    GestureBinding.instance.pointerSignalResolver.register(event, (_) {
      widget.onStep(event.scrollDelta.dy < 0 ? 1 : -1);
      event.respond(allowPlatformDefault: false);
    });
  }

  @override
  Widget build(BuildContext context) {
    final factor = widget.factor;
    final media = MediaQuery.of(context);
    final size = media.size / factor;

    return Stack(
      fit: StackFit.expand,
      children: [
        FittedBox(
          fit: BoxFit.fill,
          child: SizedBox.fromSize(
            size: size,
            child: MediaQuery(
              data: media.copyWith(
                size: size,
                devicePixelRatio: media.devicePixelRatio * factor,
              ),
              child: widget.child,
            ),
          ),
        ),
        // Register Ctrl+wheel before scrollables, while passing through
        // ordinary pointer events and wheel scrolling.
        Listener(
          behavior: HitTestBehavior.translucent,
          onPointerSignal: onWheel,
        ),
      ],
    );
  }
}
