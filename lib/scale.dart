import 'dart:io';

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'preferences.dart';
import 'style.dart';

final scaleProvider = NotifierProvider<ScaleController, int>(
  ScaleController.new,
);

class ScaleController extends Notifier<int> {
  static const min = 70;
  static const max = 180;

  @override
  int build() {
    final saved = ref.watch(preferencesProvider).integer('uiScale') ?? 100;

    return saved.clamp(min, max);
  }

  void set(int percent) {
    final next = percent.clamp(min, max);

    if (state == next) return;

    state = next;
    ref.read(preferencesProvider).save('uiScale', next);
  }

  void step(int direction) => set(state + 10 * direction);
}

class ScaledDesktop extends ConsumerStatefulWidget {
  const ScaledDesktop({super.key, required this.child});

  final Widget child;

  @override
  ConsumerState<ScaledDesktop> createState() => _ScaledDesktopState();
}

class _ScaledDesktopState extends ConsumerState<ScaledDesktop> {
  bool get modified {
    final keys = HardwareKeyboard.instance;

    return !keys.isAltPressed &&
        (keys.isControlPressed || (Platform.isMacOS && keys.isMetaPressed));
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

    final scale = ref.read(scaleProvider.notifier);

    switch (event.logicalKey) {
      case LogicalKeyboardKey.equal:
      case LogicalKeyboardKey.add:
      case LogicalKeyboardKey.numpadAdd:
        scale.step(1);
      case LogicalKeyboardKey.minus:
      case LogicalKeyboardKey.numpadSubtract:
        scale.step(-1);
      case LogicalKeyboardKey.digit0:
      case LogicalKeyboardKey.numpad0:
        scale.set(100);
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
      ref.read(scaleProvider.notifier).step(event.scrollDelta.dy < 0 ? 1 : -1);
      event.respond(allowPlatformDefault: false);
    });
  }

  @override
  Widget build(BuildContext context) {
    final factor = ref.watch(scaleProvider) / 100;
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

class ScaleMenu extends ConsumerWidget {
  const ScaleMenu({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final percent = ref.watch(scaleProvider);

    return PopupMenuButton<int>(
      tooltip: 'UI scale • Ctrl + wheel',
      onSelected: ref.read(scaleProvider.notifier).set,
      itemBuilder: (_) => [
        PopupMenuItem(
          value: percent + 10,
          enabled: percent < ScaleController.max,
          child: const Text('Zoom in     Ctrl+='),
        ),
        PopupMenuItem(
          value: percent - 10,
          enabled: percent > ScaleController.min,
          child: const Text('Zoom out   Ctrl+-'),
        ),
        const PopupMenuItem(value: 100, child: Text('Reset          Ctrl+0')),
      ],
      child: Padding(
        padding: const EdgeInsets.all(10),
        child: Text('$percent%', style: mono.copyWith(color: muted)),
      ),
    );
  }
}
