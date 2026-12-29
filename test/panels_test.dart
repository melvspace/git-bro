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
  testWidgets('resize, fit and restore a 30-lane graph across restarts', (
    tester,
  ) async {
    final repo = (await tester.runAsync(diverged))!;
    final values = <String, Object?>{
      'uiScale': 180,
      'refsWidth': 241,
      'detailsWidth': 566,
    };
    repo.commits.addAll([
      for (var i = 0; i < 30; i++)
        Commit(['branch-$i', 'base', 'Test', '2026-10-10', 'Branch $i']),
    ]);

    final size = ScaleController.initialSize(Preferences.memory(values));
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    Future<void> start() async {
      await tester.pumpWidget(const SizedBox());
      await tester.pumpWidget(_app(repo, Preferences.memory(values)));
      await tester.pumpAndSettle();
    }

    final handle = find.byKey(const ValueKey('graph-divider'));

    GraphGeometry graph() =>
        tester.widget<CommitGraph>(find.byType(CommitGraph).first).geometry;

    await start();
    final original = graph();
    final history = tester.state<HistoryState>(find.byType(History));
    history.horizontal.jumpTo(90);
    await tester.pumpAndSettle();
    await tester.drag(
      handle,
      const Offset(198, 0),
      kind: PointerDeviceKind.mouse,
    );
    await tester.pumpAndSettle();
    final manual = graph();
    expect(manual.width, greaterThan(272));
    expect(manual.width - original.width, closeTo(110, 0.01));
    expect(manual.spacing, original.spacing);
    expect(values['graphWidth'], manual.width.round());
    expect(history.horizontal.offset, 90);

    await tester.tap(handle);
    await tester.pump(const Duration(milliseconds: 75));
    await tester.tap(handle);
    await tester.pumpAndSettle();
    expect(graph().isVisible(29, 0), isTrue);
    expect(history.horizontal.hasClients, isFalse);
    expect(find.byTooltip('Restore graph width'), findsOneWidget);

    await start();
    expect(graph().maxOffset, 0);
    expect(graph().spacing, lessThan(manual.spacing));
    await tester.tap(find.byTooltip('Restore graph width'));
    await tester.pumpAndSettle();
    expect(graph().width, manual.width.roundToDouble());
    expect(graph().spacing, manual.spacing);
    expect(find.byTooltip('Fit all 30 lanes'), findsOneWidget);

    tester.view.physicalSize = const Size(1800, 1152);
    await tester.pumpAndSettle();
    expect(graph().width, lessThan(manual.width));
    tester.view.physicalSize = size;
    await tester.pumpAndSettle();
    expect(graph().width, manual.width.roundToDouble());

    await tester.tap(find.byTooltip('Fit all 30 lanes'));
    await tester.pumpAndSettle();
    final fitted = graph();
    await tester.drag(
      handle,
      const Offset(-108, 0),
      kind: PointerDeviceKind.mouse,
    );
    await tester.pumpAndSettle();
    expect(graph().width, closeTo(fitted.width - 60, 0.01));
    expect(graph().spacing, manual.spacing);
    expect(values['fitGraph'], 0);
    expect(tester.takeException(), isNull);
  });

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
    expect(laneStep().dy, closeTo(28 * 1.8, 1));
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
    expect(laneStep(), const Offset(28, 28));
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
        (w) =>
            w is SplitHandle &&
            w.axis == Axis.horizontal &&
            w.key != const ValueKey('graph-divider'),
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
