import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/graph.dart';
import 'package:git_bro/repository.dart';

const height = GraphGeometry.rowHeight;

Commit commit(String id, [List<String> parents = const []]) => Commit([
  id,
  parents.join(' '),
  'Nora Jones',
  '2026-10-10',
  'Change $id',
]);

// Render the middle row with a blank row above and below to catch bleed.
Future<int Function(int, int)> renderAlpha(
  WidgetTester tester,
  GraphPainter painter,
  double scale,
) async {
  final recorder = ui.PictureRecorder();
  final canvas = Canvas(recorder)
    ..scale(scale)
    ..translate(0, height);
  painter.paint(canvas, const Size(200, height));
  final picture = recorder.endRecording();
  final width = (200 * scale).ceil();
  final rgba = await tester.runAsync(() async {
    final image = await picture.toImage(width, (height * 3 * scale).ceil());
    final bytes = await image.toByteData(format: ui.ImageByteFormat.rawRgba);
    image.dispose();

    return bytes!;
  });
  picture.dispose();

  return (int x, int y) => rgba!.getUint8(4 * (y * width + x) + 3);
}

void main() {
  test('parallel tracks meet at the shared parent even across pages', () {
    final history = [
      commit('merge', ['left', 'right']),
      commit('right', ['base']),
      commit('left', ['base']),
      commit('base'),
    ];
    final whole = layout(history);
    expect(whole.map((row) => row.lane), [0, 1, 0, 0]);
    expect(whole.first.merge, isTrue);
    expect(whole.last.before, ['base', 'base']);
    expect(whole.last.after, isEmpty);

    for (var split = 1; split < history.length; split++) {
      final first = layout(history.sublist(0, split));
      final rest = layout(history.sublist(split), initial: first.last.after);

      for (final (i, row) in [...first, ...rest].indexed) {
        expect(row.lane, whole[i].lane);
        expect(row.before, whole[i].before);
        expect(row.after, whole[i].after);
      }
    }
  });

  test('a free slot can be reused without moving its neighbours', () {
    final rows = layout([
      commit('octopus', ['a', 'b', 'c']),
      commit('b'),
      commit('other', ['d']),
      commit('c', ['a']),
      commit('d', ['a']),
      commit('a'),
    ]);

    expect(rows[1].after, ['a', null, 'c']);
    expect(rows[2].lane, 1);
    expect(rows[2].after, ['a', 'd', 'c']);
    expect(rows[3].lane, 2);
    expect(rows.last.before, ['a', 'a', 'a']);
    expect(rows.last.after, isEmpty);
  });

  test('wide histories keep every branch separate until its parent', () {
    final tips = [
      for (var i = 0; i < 30; i++) commit('tip-$i', ['base']),
    ];
    final first = layout(tips.sublist(0, 12));
    final rest = layout(
      [...tips.skip(12), commit('base')],
      initial: first.last.after,
    );

    expect([...first, ...rest].map((row) => row.lane), [
      for (var i = 0; i < tips.length; i++) i,
      0,
    ]);
    expect(rest.last.before, List.filled(tips.length, 'base'));
    expect(rest.last.after, isEmpty);
  });

  test('initials preserve graphemes and support single names', () {
    expect(authorInitials('  noa   middle   smith '), 'NS');
    expect(authorInitials('маша'), 'М');
    expect(authorInitials('李 雷'), '李雷');
    expect(authorInitials('E\u0301mile Zola'), 'E\u0301Z');
    expect(authorInitials('   '), '?');
  });

  test('fractional zoom keeps neighbouring tracks whole pixels apart', () {
    for (final ratio in [0.7, 1.0, 1.25, 1.5, 1.8]) {
      final geometry = GraphGeometry.fit(
        9,
        668,
        pixelRatio: ratio,
      );
      final spacing = geometry.spacing * ratio;
      expect(spacing, closeTo(spacing.round(), 0.001));
      expect(geometry.center(8), lessThanOrEqualTo(geometry.width - 19));
    }
  });

  test('narrow panes and more history do not compress the lanes', () {
    for (final ratio in [0.7, 1.0, 1.25, 1.5, 1.8, 2.5]) {
      final compact = GraphGeometry.fit(
        9,
        471,
        pixelRatio: ratio,
      );
      final dense = GraphGeometry.fit(
        40,
        380,
        pixelRatio: ratio,
      );

      expect(compact.spacing * ratio, closeTo(28 * ratio, 0.51));
      expect(dense.spacing, compact.spacing);
      expect(dense.width, lessThan(190));
      expect(dense.maxOffset, greaterThan(0));
      expect(dense.reveal(1, 0), 0);

      for (var lane = 0; lane < 40; lane++) {
        final offset = dense.reveal(lane, 0);
        expect(dense.isVisible(lane, offset), isTrue);
        expect(dense.reveal(lane, offset), offset);
        expect(dense.reveal(0, offset), 0);
      }
    }
  });

  test('manual width preserves zoom and fit shows every loaded lane', () {
    for (final ratio in [0.7, 1.0, 1.25, 1.8, 2.5]) {
      final manual = GraphGeometry.fit(
        30,
        1300,
        preferredWidth: 920,
        pixelRatio: ratio,
      );
      final narrow = GraphGeometry.fit(
        30,
        471,
        preferredWidth: 920,
        pixelRatio: ratio,
      );
      final fit = GraphGeometry.fit(
        30,
        471,
        fitAll: true,
        pixelRatio: ratio,
      );

      expect(manual.width, 920);
      expect(manual.maxOffset, 0);
      expect(narrow.width, narrow.maxWidth);
      expect(narrow.spacing, manual.spacing);
      expect(narrow.maxOffset, greaterThan(0));
      expect(fit.maxOffset, 0);
      expect(fit.spacing, lessThan(narrow.spacing));
      expect(fit.center(29), closeTo(fit.width - GraphGeometry.margin, 0.01));

      for (var lane = 0; lane < 30; lane++) {
        expect(manual.isVisible(lane, 0), isTrue);
        expect(fit.isVisible(lane, 0), isTrue);
      }

      final expanded = GraphGeometry.fit(
        30,
        1300,
        fitAll: true,
        pixelRatio: ratio,
      );
      expect(expanded.width, expanded.contentWidth);
      expect(expanded.spacing, manual.spacing);
      expect(expanded.maxOffset, 0);
    }
  });

  test('widening the pane never takes space away from commit metadata', () {
    var previous = 0.0;

    for (var width = 380.0; width <= 1500; width++) {
      final graph = GraphGeometry.fit(30, width);
      final remaining = width - graph.titleStart;

      expect(remaining, greaterThanOrEqualTo(previous));
      previous = remaining;
    }
  });

  final branch = layout(
    [commit('branch-4')],
    initial: List.generate(12, (i) => 'branch-$i'),
  ).single;

  test('resizing keeps a marker on its lane until the edge reaches it', () {
    for (final ratio in [1.0, 1.25, 1.8, 2.5]) {
      for (var width = 180.0; width >= 110; width -= 0.5) {
        final geometry = GraphGeometry.fit(
          12,
          500,
          preferredWidth: width,
          pixelRatio: ratio,
        );
        final painter = GraphPainter(
          row: branch,
          geometry: geometry,
          head: true,
        );
        final lane = geometry.center(branch.lane);
        final edge = width - geometry.gutter / 2;

        expect(painter.marker, lane <= edge ? lane : edge);
      }
    }
  });

  test('panning pins and gradually dims markers on either side', () {
    final geometry = GraphGeometry.fit(
      12,
      500,
      preferredWidth: 112,
    );
    final inset = geometry.gutter / 2;
    final lane = geometry.center(branch.lane);

    for (final (edge, direction) in [
      (inset, -1),
      (geometry.width - inset, 1),
    ]) {
      GraphPainter at(double pastEdge) => GraphPainter(
        row: branch,
        geometry: geometry,
        offset: lane - edge - direction * pastEdge,
        head: false,
      );

      expect(at(-8).marker, edge - direction * 8);
      expect(at(0).marker, edge);
      expect(at(0).pinProgress, 0);
      expect(at(10).marker, edge);
      expect(at(10).pinProgress, closeTo(0.5, 0.01));
      expect(at(30).marker, edge);
      expect(at(30).pinProgress, 1);
    }
  });

  testWidgets('avatars follow their lane even in a dense graph', (
    tester,
  ) async {
    final rows = layout([
      commit('merge', ['left', 'right']),
      commit('right', ['base']),
    ]);

    Future<void> render(GraphRow row, GraphGeometry geometry) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Align(
            alignment: Alignment.topLeft,
            child: SizedBox(
              width: 660,
              height: height,
              child: CommitGraph(
                row: row,
                geometry: geometry,
                head: true,
                child: const Text('A commit'),
              ),
            ),
          ),
        ),
      );
    }

    final wide = GraphGeometry.fit(5, 660);
    await render(rows.last, wide);
    final avatar = tester.getCenter(find.text('NJ'));
    expect(avatar.dx, closeTo(wide.center(1), 0.1));
    expect(avatar.dy, closeTo(height / 2, 0.1));
    expect(tester.getTopLeft(find.text('A commit')).dx, wide.titleStart);

    await render(rows.first, wide);
    expect(find.text('NJ'), findsNothing);
    await render(rows.last, GraphGeometry.fit(24, 380));
    expect(tester.getCenter(find.text('NJ')), avatar);
    expect(tester.takeException(), isNull);
  });

  testWidgets('merge strokes fade only toward hidden lanes', (tester) async {
    final row = layout([
      commit('merge', List.generate(12, (i) => 'branch-$i')),
    ]).single;
    final geometry = GraphGeometry.fit(
      12,
      500,
      preferredWidth: 181,
    );

    for (final scale in [1.0, 1.25, 1.5, 1.8]) {
      for (final offset in [0.0, geometry.maxOffset / 2, geometry.maxOffset]) {
        final painter = GraphPainter(
          row: row,
          geometry: geometry,
          offset: offset,
          head: false,
        );
        final alpha = await renderAlpha(
          tester,
          painter,
          scale,
        );

        int at(double x) =>
            alpha((x * scale).floor(), (height * 1.5 * scale).floor());

        void expectFade(double edge, double direction) {
          final halfway = at(edge + direction * 12);
          final tint = at(190);

          expect(at(edge - direction * 2), tint);
          expect(at(edge), closeTo(tint, 3));
          expect(at(edge + direction * 6), lessThan(halfway));
          expect(halfway, inInclusiveRange(110, 160));
          expect(at(edge + direction * 18), greaterThan(halfway));
        }

        expect(at(90), 255);
        expect(at(painter.marker), 255);

        if (offset > 0) {
          expectFade(geometry.left(offset), 1);
        } else {
          expect(at(40), 255);
        }

        if (offset < geometry.maxOffset) {
          expectFade(geometry.right(offset), -1);
        } else {
          expect(at(140), 255);
        }
      }
    }
  });

  testWidgets('straight tracks match the fade at both sides while panning', (
    tester,
  ) async {
    final row = layout(
      [
        commit('branch-0', ['parent']),
      ],
      initial: List.generate(12, (i) => 'branch-$i'),
    ).single;
    final painter = GraphPainter(
      row: row,
      geometry: GraphGeometry.fit(
        12,
        500,
        preferredWidth: 176,
      ),
      head: false,
      offset: 2,
    );
    final alpha = await renderAlpha(
      tester,
      painter,
      1,
    );

    // Sample above the row tint, halfway through each 24-pixel fade.
    final y = height.toInt() + 1;
    expect(alpha(46, y), closeTo(128, 1));
    expect(alpha(130, y), closeTo(128, 1));
    expect(alpha(74, y), 255);
    expect(alpha(18, y), 0);
    expect(alpha(158, y), 0);
  });

  testWidgets('tracks reach each edge without covering adjacent rows', (
    tester,
  ) async {
    final row = layout([
      commit('top', ['middle']),
      commit('middle', ['bottom']),
    ])[1];

    for (final scale in [1.0, 1.5, 1.8]) {
      final painter = GraphPainter(
        row: row,
        geometry: GraphGeometry.fit(1, 200),
        head: true,
      );
      final pixel = await renderAlpha(
        tester,
        painter,
        scale,
      );

      int alpha(int y) => pixel((20 * scale).floor(), y);

      expect(alpha((height * scale).floor() - 1), 0);
      expect(alpha((height * scale).ceil()), 255);
      expect(alpha((height * 2 * scale).floor() - 1), 255);
      expect(alpha((height * 2 * scale).ceil()), 0);
    }
  });

  testWidgets('a selected HEAD leaves the full row highlight unobstructed', (
    tester,
  ) async {
    final row = layout([commit('only')]).single;
    final geometry = GraphGeometry.fit(1, 200);
    final painter = GraphPainter(
      row: row,
      geometry: geometry,
      head: true,
      selected: true,
    );

    for (final scale in [0.7, 1.0, 1.25, 1.5, 1.8]) {
      final alpha = await renderAlpha(
        tester,
        painter,
        scale,
      );
      final middle = (height * 1.5 * scale).floor();
      expect(alpha((100 * scale).floor(), middle), 0);
      expect(alpha((20 * scale).floor(), middle), 255);

      for (var x = 0; x < (40 * scale).ceil(); x++) {
        expect(alpha(x, (height * scale).floor() - 1), 0);
        expect(alpha(x, (height * 2 * scale).ceil()), 0);
      }
    }
  });
}
