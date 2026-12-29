import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/preferences.dart';
import 'package:git_bro/scale.dart';

void main() {
  test('startup dimensions use the same saved zoom as the viewport', () {
    for (final (scale, size) in [
      (null, const Size(1280, 720)),
      (90, const Size(1152, 648)),
      (125, const Size(1600, 900)),
      (180, const Size(2304, 1296)),
      (500, const Size(2304, 1296)),
      (0, const Size(896, 504)),
    ]) {
      final preferences = Preferences.memory({'uiScale': scale});

      expect(ScaleController.initialSize(preferences), size);
    }
  });

  testWidgets(
    'scale changes layout, captures Ctrl+wheel and survives restart',
    (tester) async {
      final values = <String, Object?>{};
      final scroll = ScrollController();
      addTearDown(scroll.dispose);

      Widget app() => ProviderScope(
        overrides: [
          preferencesProvider.overrideWithValue(Preferences.memory(values)),
        ],
        child: MaterialApp(
          builder: (_, child) => ScaledDesktop(child: child!),
          home: Scaffold(
            body: Column(
              children: [
                const ScaleMenu(),
                const TextField(),
                Expanded(
                  child: ListView.builder(
                    controller: scroll,
                    itemExtent: 30,
                    itemCount: 100,
                    itemBuilder: (_, i) => Text('Line $i'),
                  ),
                ),
              ],
            ),
          ),
        ),
      );

      Future<void> wheel() async {
        await tester.sendEventToBinding(
          PointerScrollEvent(
            position: tester.getCenter(find.byType(ListView)),
            scrollDelta: const Offset(0, 60),
          ),
        );
        await tester.pumpAndSettle();
      }

      await tester.pumpWidget(app());
      await tester.tap(find.byType(TextField));
      await tester.sendKeyDownEvent(LogicalKeyboardKey.controlLeft);
      await tester.sendKeyEvent(LogicalKeyboardKey.equal);
      await tester.pump();
      expect(find.text('110%'), findsOneWidget);
      expect(
        tester.getSize(find.byType(Scaffold)).width,
        closeTo(800 / 1.1, 0.01),
      );

      await tester.sendKeyEvent(LogicalKeyboardKey.minus);
      await tester.pump();
      expect(find.text('100%'), findsOneWidget);
      await wheel();
      expect(scroll.offset, 0);
      expect(find.text('90%'), findsOneWidget);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.controlLeft);
      await wheel();
      expect(scroll.offset, greaterThan(0));
      expect(values['uiScale'], 90);

      await tester.pumpWidget(const SizedBox());
      await tester.pumpWidget(app());
      expect(find.text('90%'), findsOneWidget);
      await tester.sendKeyDownEvent(LogicalKeyboardKey.controlLeft);
      await tester.sendKeyEvent(LogicalKeyboardKey.digit0);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.controlLeft);
      await tester.pump();
      expect(find.text('100%'), findsOneWidget);
    },
  );

  test('scale clamps out of range preferences and repeated steps', () {
    final container = ProviderContainer(
      overrides: [
        preferencesProvider.overrideWithValue(
          Preferences.memory({'uiScale': -10}),
        ),
      ],
    );
    addTearDown(container.dispose);
    expect(container.read(scaleProvider), ScaleController.min);
    container.read(scaleProvider.notifier).set(10000);
    expect(container.read(scaleProvider), ScaleController.max);
  });
}
