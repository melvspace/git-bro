import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/changes.dart';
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
    'resizes panels, remembers widths and keeps compact navigation usable',
    (tester) async {
      final repo = (await tester.runAsync(diverged))!;
      final values = <String, Object?>{};
      tester.view.physicalSize = const Size(1440, 900);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);

      Widget app() => ProviderScope(
        overrides: [
          repositoryProvider((repo.root, 500)).overrideWith((_) async => repo),
          preferencesProvider.overrideWithValue(Preferences.memory(values)),
        ],
        child: MaterialApp(
          builder: (_, child) => ScaledDesktop(child: child!),
          home: Scaffold(body: Workspace(path: repo.root, active: true)),
        ),
      );

      await tester.pumpWidget(app());
      await tester.pumpAndSettle();
      final refs = find.byType(ReferencePanel);
      final splitters = find.byWidgetPredicate(
        (w) => w is SplitHandle && w.axis == Axis.horizontal,
      );
      final graph = tester.getRect(find.byType(History));
      final right = tester.getRect(find.byType(ChangePanes));
      expect(graph.left - tester.getRect(refs).right, 1);
      expect(right.left - graph.right, 1);
      expect(tester.getSize(splitters.first).width, 9);
      final original = tester.getSize(refs).width;
      await tester.drag(splitters.first, const Offset(95, 0));
      await tester.pumpAndSettle();
      final changed = tester.getSize(refs).width;
      expect(changed, greaterThan(original));
      expect(values['refsWidth'], changed.round());
      await tester.drag(splitters.at(1), const Offset(-60, 0));
      await tester.pumpAndSettle();
      expect(values['detailsWidth'], isNotNull);
      final stageDivider = find.byWidgetPredicate(
        (w) => w is SplitHandle && w.axis == Axis.vertical,
      );
      expect(tester.getSize(stageDivider).height, 9);
      await tester.drag(stageDivider, const Offset(0, 90));
      await tester.pumpAndSettle();
      expect(values['stageSplit'], isNotNull);

      await tester.pumpWidget(const SizedBox());
      await tester.pumpWidget(app());
      await tester.pumpAndSettle();
      expect(tester.getSize(refs).width, closeTo(changed, 1));
      expect(find.byType(ChangePanes), findsOneWidget);

      for (final size in [
        const Size(900, 600),
        const Size(680, 500),
        const Size(600, 400),
        const Size(420, 270),
      ]) {
        tester.view.physicalSize = size;
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
      }

      await tester.tap(find.byTooltip('Toggle references'));
      await tester.pumpAndSettle();
      expect(refs, findsOneWidget);
      await tester.tap(find.byTooltip('Toggle references'));
      await tester.pumpAndSettle();
      expect(refs, findsNothing);
      await tester.tap(find.byTooltip('Show graph'));
      await tester.pumpAndSettle();
      expect(find.byType(History), findsOneWidget);

      tester.view.physicalSize = const Size(900, 500);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    },
  );
}
