import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/history.dart';
import 'package:git_bro/preferences.dart';
import 'package:git_bro/refs.dart';
import 'package:git_bro/repository.dart';
import 'package:git_bro/scale.dart';
import 'package:git_bro/workspace.dart';
import 'package:headless/ui_kit.dart';

import 'revisions_test.dart' show diverged;

void main() {
  testWidgets(
    'graph, sidebar and commit drops work at a non-default UI scale',
    (tester) async {
      final repo = (await tester.runAsync(diverged))!;
      tester.view.physicalSize = const Size(1560, 960);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            preferencesProvider.overrideWithValue(
              Preferences.memory({'uiScale': 120}),
            ),
            repositoryProvider((repo.root, 500))
                .overrideWith((_) async => repo),
          ],
          child: MaterialApp(
            builder: (_, child) =>
                ScaledDesktop(child: DragRegion(child: child!)),
            home: Scaffold(body: Workspace(path: repo.root, active: true)),
          ),
        ),
      );
      await tester.pumpAndSettle();

      Finder graph(String text) =>
          find.descendant(of: find.byType(History), matching: find.text(text));

      Finder sidebar(String text) => find.descendant(
        of: find.byType(ReferencePanel),
        matching: find.text(text),
      );

      Future<void> drag(Finder from, Finder to) async {
        final gesture = await tester.startGesture(tester.getCenter(from));
        await gesture.moveBy(const Offset(20, 0));
        await tester.pump();
        await gesture.moveTo(tester.getCenter(to));
        await tester.pump();
        await gesture.up();
        await tester.pumpAndSettle();
      }

      final subject = tester.getCenter(graph('Main'));
      final bounds = tester.getRect(find.byType(History));
      final hovering = await tester.startGesture(
        tester.getCenter(graph('Topic')),
        kind: PointerDeviceKind.mouse,
      );
      await hovering.moveBy(const Offset(20, 0));
      await tester.pump();

      for (final x in [
        bounds.left + 15,
        tester.getCenter(graph('main')).dx,
        subject.dx,
        bounds.right - 120,
        bounds.right - 20,
      ]) {
        await hovering.moveTo(Offset(x, subject.dy));
        await tester.pump(const Duration(milliseconds: 600));
        final outline = find.byWidgetPredicate(
          (w) =>
              w is DecoratedBox &&
              w.decoration is BoxDecoration &&
              (w.decoration as BoxDecoration).border ==
                  Border.all(color: accent, width: 1.5),
        );
        expect(outline, findsOneWidget);
        expect(tester.getRect(outline).width, closeTo(bounds.width, 1));
        expect(find.textContaining('Drag onto'), findsNothing);
        expect(find.byType(DragLabel), findsNothing);
      }

      final badge = tester.getCenter(graph('main'));
      final row = tester.getRect(
        find.ancestor(of: graph('Main'), matching: find.byType(CommitGraph)),
      );
      await hovering.moveTo(Offset(badge.dx, row.top + 1));
      await tester.pump();
      expect(find.byType(DragLabel), findsNothing);
      await hovering.moveTo(const Offset(1, 1));
      await tester.pump();
      expect(find.byType(DragLabel), findsOneWidget);
      await hovering.up();
      await tester.pumpAndSettle();
      expect(find.byType(DragLabel), findsNothing);

      await drag(graph('feature/foo/bar'), sidebar('main'));
      expect(find.text('Merge into target…'), findsOneWidget);
      expect(find.text('Choose an action'), findsNothing);
      final anchor = tester.getCenter(sidebar('main'));
      final popup = tester.getRect(find.text('SOURCE'));
      expect(popup.left, closeTo(anchor.dx + 20, 6));
      expect(popup.top, closeTo(anchor.dy + 20, 8));
      expect(find.text('Rebase source onto target…'), findsOneWidget);
      await tester.tap(find.text('Merge into target…'));
      await tester.pumpAndSettle();
      expect(find.text('Merge feature/foo/bar into main?'), findsOneWidget);
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();

      await tester.tap(sidebar('feature'));
      await tester.pumpAndSettle();
      await tester.tap(sidebar('foo'));
      await tester.pumpAndSettle();
      await drag(sidebar('bar'), graph('main'));
      expect(find.text('Squash and stage…'), findsOneWidget);
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();

      await drag(graph('Topic'), graph('main'));
      expect(find.textContaining('Cherry-pick '), findsOneWidget);
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();

      await drag(graph('Topic'), graph('Main'));
      expect(find.textContaining('Compare '), findsOneWidget);
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      await tester.tap(graph('main'), buttons: kSecondaryMouseButton);
      await tester.pumpAndSettle();
      expect(find.text('Show history'), findsOneWidget);
      expect(find.text('Copy commit subject'), findsNothing);
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      await tester.tap(graph('Topic'), buttons: kSecondaryMouseButton);
      await tester.pumpAndSettle();
      expect(find.text('Copy commit hash'), findsOneWidget);
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();

      final after = await tester.runAsync(() => Repository.open(repo.root));
      expect(after!.head, repo.head);
      expect(after.refs, repo.refs);
    },
  );
}
