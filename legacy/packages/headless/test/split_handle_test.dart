import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:headless/ui_kit.dart';

void main() {
  testWidgets('a splitter reports the whole drag from pointer down', (
    tester,
  ) async {
    for (final axis in Axis.values) {
      var distance = 0.0;
      await tester.pumpWidget(
        MaterialApp(
          home: Stack(
            children: [
              SplitHandle(
                axis: axis,
                offset: 100,
                onDrag: (delta) => distance += delta,
                onReset: () {},
              ),
            ],
          ),
        ),
      );

      final horizontal = axis == Axis.horizontal;
      await tester.drag(
        find.byType(SplitHandle),
        horizontal ? const Offset(80, 0) : const Offset(0, -80),
      );
      await tester.pumpAndSettle();
      expect(distance, horizontal ? 80 : -80);
    }
  });
}
