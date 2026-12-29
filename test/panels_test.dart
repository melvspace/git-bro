import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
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

Widget _app(Repository repo, Preferences preferences) => ProviderScope(
  overrides: [
    repositoryProvider((repo.root, 500)).overrideWith((_) async => repo),
    preferencesProvider.overrideWithValue(preferences),
  ],
  child: MaterialApp(
    builder: (_, child) => ScaledDesktop(child: child!),
    home: Scaffold(body: Workspace(path: repo.root, active: true)),
  ),
);

void main() {
  testWidgets('wide history keeps lanes and branch labels readable at 180%', (
    tester,
  ) async {
    final repo = (await tester.runAsync(diverged))!;
    final prefs = Preferences.memory({
      'uiScale': 180,
      'refsWidth': 241,
      'detailsWidth': 566,
    });

    // Wider history below the two visible branches sets the column width.
    repo.commits.add(
      Commit([
        'older-merge',
        List.generate(9, (i) => 'parent-$i').join(' '),
        'Test',
        '2026-10-10',
        'Merge branches',
      ]),
    );
    tester.view.physicalSize = ScaleController.initialSize(prefs);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(_app(repo, prefs));
    await tester.pumpAndSettle();

    Finder inGraph(String value) =>
        find.descendant(of: find.byType(History), matching: find.text(value));

    Offset laneStep() {
      final avatars = inGraph('T');

      return tester.getCenter(avatars.at(1)) - tester.getCenter(avatars.first);
    }

    expect(laneStep().dx, closeTo(28 * 1.8, 1));
    expect(laneStep().dy, closeTo(36 * 1.8, 1));
    expect(inGraph('feature/foo/bar'), findsOneWidget);
    expect(inGraph('2026-10-10'), findsNothing);
    expect(tester.takeException(), isNull);

    final position = tester.getCenter(inGraph('T').first);
    final trackpad = await tester.createGesture(
      kind: PointerDeviceKind.trackpad,
    );
    await trackpad.panZoomStart(position);
    await trackpad.panZoomUpdate(position, pan: const Offset(-36, 0));
    await trackpad.panZoomEnd();
    await tester.pumpAndSettle();
    final history = tester.state<HistoryState>(find.byType(History));
    expect(history.horizontal.offset, closeTo(20, 0.01));

    await tester.sendKeyDownEvent(LogicalKeyboardKey.controlLeft);
    await tester.sendKeyEvent(LogicalKeyboardKey.digit0);
    await tester.sendKeyUpEvent(LogicalKeyboardKey.controlLeft);
    await tester.pumpAndSettle();
    expect(history.horizontal.hasClients, isFalse);
    expect(laneStep(), const Offset(28, 36));
    expect(inGraph('2026-10-10'), findsWidgets);
    expect(inGraph('Test'), findsWidgets);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'resizes panels, remembers widths and keeps compact navigation usable',
    (tester) async {
      final repo = (await tester.runAsync(diverged))!;
      final values = <String, Object?>{};
      tester.view.physicalSize = const Size(1440, 900);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);

      await tester.pumpWidget(_app(repo, Preferences.memory(values)));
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
      await tester.pumpWidget(_app(repo, Preferences.memory(values)));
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
