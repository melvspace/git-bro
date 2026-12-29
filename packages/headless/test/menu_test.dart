import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:headless/ui_kit.dart';

void main() {
  testWidgets(
    'menu follows the pointer, flips at edges, and respects UI scale',
    (tester) async {
      late BuildContext context;
      await tester.pumpWidget(
        MaterialApp(
          theme: graphiteTheme(),
          builder: (_, child) => ScaleViewport(
            factor: 1.5,
            onStep: (_) {},
            onReset: () {},
            child: child!,
          ),
          home: Builder(
            builder: (ctx) {
              context = ctx;

              return const Scaffold();
            },
          ),
        ),
      );

      Future<int?> menu(Offset position) => showDesktopMenu(
        context: context,
        position: position,
        commands: [
          for (var i = 0; i < 4; i++)
            MenuCommand(
              value: i,
              label: 'Command $i',
              icon: Icons.folder,
              enabled: i != 1,
            ),
        ],
      );

      final first = menu(const Offset(90, 130));
      await tester.pumpAndSettle();
      final rect = tester.getRect(find.text('Command 0'));
      expect(rect.left, inInclusiveRange(130, 180));
      expect(rect.top, inInclusiveRange(132, 180));
      await tester.sendKeyEvent(LogicalKeyboardKey.arrowDown);
      await tester.sendKeyEvent(LogicalKeyboardKey.arrowDown);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();
      expect(await first, 2);

      final second = menu(const Offset(799, 599));
      await tester.pumpAndSettle();
      final last = tester.getRect(find.text('Command 3'));
      expect(last.right, lessThan(799));
      expect(last.bottom, lessThan(599));
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      expect(await second, isNull);

      final third = menu(const Offset(20, 20));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Command 1'));
      await tester.pumpAndSettle();
      expect(find.text('Command 0'), findsOneWidget);
      await tester.tapAt(const Offset(740, 410));
      await tester.pumpAndSettle();
      expect(await third, isNull);
    },
  );

  testWidgets('long menus scroll and can be operated entirely by keyboard', (
    tester,
  ) async {
    late BuildContext context;
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (ctx) {
            context = ctx;

            return const Scaffold();
          },
        ),
      ),
    );
    final chosen = showDesktopMenu<int>(
      context: context,
      position: const Offset(790, 560),
      header: const MenuHeading(title: 'Actions', icon: Icons.settings),
      commands: [
        for (var i = 0; i < 60; i++)
          MenuCommand(
            value: i,
            label: 'Action $i',
            icon: Icons.edit,
          ),
      ],
    );
    await tester.pumpAndSettle();
    await tester.sendKeyEvent(LogicalKeyboardKey.end);
    await tester.pumpAndSettle();
    expect(find.text('Action 59').hitTestable(), findsOneWidget);
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    expect(await chosen, 59);
  });
}
