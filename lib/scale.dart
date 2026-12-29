import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'preferences.dart';

final scaleProvider = NotifierProvider<ScaleController, int>(
  ScaleController.new,
);

class ScaleController extends Notifier<int> {
  static const min = 70;
  static const max = 180;

  static int preferred(Preferences preferences) =>
      (preferences.integer('uiScale') ?? 100).clamp(min, max);

  static Size initialSize(Preferences preferences) {
    final percent = preferred(preferences);

    return Size(
      (1280 * percent / 100).roundToDouble(),
      (720 * percent / 100).roundToDouble(),
    );
  }

  @override
  int build() => preferred(ref.watch(preferencesProvider));

  void set(int percent) {
    final next = percent.clamp(min, max);

    if (state == next) return;

    state = next;
    ref.read(preferencesProvider).save('uiScale', next);
  }

  void step(int direction) => set(state + 10 * direction);
}

class ScaledDesktop extends ConsumerWidget {
  const ScaledDesktop({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final scale = ref.read(scaleProvider.notifier);

    return ScaleViewport(
      factor: ref.watch(scaleProvider) / 100,
      onStep: scale.step,
      onReset: () => scale.set(100),
      child: child,
    );
  }
}

class ScaleMenu extends ConsumerWidget {
  const ScaleMenu({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final percent = ref.watch(scaleProvider);

    final scale = ref.read(scaleProvider.notifier);

    return Tooltip(
      message: 'UI scale • Ctrl + wheel',
      child: InkWell(
        onTap: () => showActionMenu(
          context: context,
          position: belowWidget(context),
          width: 208,
          actions: [
            MenuAction(
              'Zoom in',
              LucideIcons.zoomIn,
              () => scale.step(1),
              shortcut: 'Ctrl+=',
              enabled: percent < ScaleController.max,
            ),
            MenuAction(
              'Zoom out',
              LucideIcons.zoomOut,
              () => scale.step(-1),
              shortcut: 'Ctrl+-',
              enabled: percent > ScaleController.min,
            ),
            MenuAction(
              'Reset to 100%',
              LucideIcons.rotateCcw,
              () => scale.set(100),
              shortcut: 'Ctrl+0',
              dividerBefore: true,
            ),
          ],
        ),
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Center(
            widthFactor: 1,
            child: Text('$percent%', style: mono.copyWith(color: muted)),
          ),
        ),
      ),
    );
  }
}
