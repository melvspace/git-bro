import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:headless/headless.dart';

void main() {
  for (final axis in Axis.values) {
    testWidgets('keeps visible selections on resize along $axis', (
      tester,
    ) async {
      final controller = ScrollController();
      addTearDown(controller.dispose);
      var selected = 4;

      Future<void> resize(double size) async {
        await tester.pumpWidget(
          MaterialApp(
            home: Align(
              child: SizedBox.square(
                dimension: size,
                child: ListView.builder(
                  scrollDirection: axis,
                  controller: controller,
                  itemExtent: 30,
                  itemCount: 40,
                  physics: KeepVisiblePhysics(
                    index: () => selected,
                    itemExtent: 30,
                  ),
                  itemBuilder: (_, _) => const SizedBox.shrink(),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
      }

      await resize(180);
      expect(controller.offset, 0);
      await resize(100);
      expect(controller.offset, 50);
      await resize(80);
      expect(controller.offset, 70);

      controller.jumpTo(300);
      await tester.pumpAndSettle();
      await resize(70);
      expect(controller.offset, 300);
      selected = 20;
      await resize(60);
      expect(controller.offset, 300);
      selected = 11;
      await resize(45);
      expect(controller.offset, 315);
    });
  }
}
