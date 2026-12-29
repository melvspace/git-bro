import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/history.dart';
import 'package:git_bro/preferences.dart';
import 'package:git_bro/refs.dart';
import 'package:git_bro/repository.dart';
import 'package:git_bro/scale.dart';
import 'package:git_bro/workspace.dart';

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
            builder: (_, child) => ScaledDesktop(child: child!),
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

      await drag(graph('feature/foo/bar'), sidebar('main'));
      expect(find.text('Merge feature/foo/bar into main'), findsOneWidget);
      expect(find.text('Rebase feature/foo/bar onto main'), findsOneWidget);
      await tester.tap(find.text('Merge feature/foo/bar into main'));
      await tester.pumpAndSettle();
      expect(find.text('Merge feature/foo/bar into main?'), findsOneWidget);
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();

      await tester.tap(sidebar('feature'));
      await tester.pumpAndSettle();
      await tester.tap(sidebar('foo'));
      await tester.pumpAndSettle();
      await drag(sidebar('bar'), graph('main'));
      expect(find.text('Squash feature/foo/bar into main'), findsOneWidget);
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();

      await drag(graph('Topic'), graph('main'));
      expect(find.textContaining('Cherry-pick '), findsOneWidget);
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();

      await drag(graph('Topic'), graph('Main'));
      expect(find.textContaining('Compare '), findsOneWidget);
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
      final after = await tester.runAsync(() => Repository.open(repo.root));
      expect(after!.head, repo.head);
      expect(after.refs, repo.refs);
    },
  );
}
