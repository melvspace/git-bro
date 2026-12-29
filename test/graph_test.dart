import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/graph.dart';
import 'package:git_bro/repository.dart';

Commit commit(String id, [List<String> parents = const []]) => Commit([
  id,
  parents.join(' '),
  'Nora Jones',
  '2026-10-10',
  'Change $id',
]);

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
        expect(row.joins, whole[i].joins);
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

  test('dense histories share an existing path without losing its edge', () {
    final siblings = List.generate(8, (index) => 'branch-$index');
    final rows = layout([
      commit('octopus', siblings),
      commit(siblings.last, [siblings.first]),
      for (final id in siblings.skip(1).take(6)) commit(id),
      commit(siblings.first),
    ]);

    expect(rows.first.after, siblings);
    expect(rows[1].lane, 7);
    expect(rows[1].joins, [0]);
    expect(rows[1].after, siblings.take(7));
    expect(rows.last.before, [siblings.first]);
    expect(rows.last.after, isEmpty);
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
              height: 36,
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
    expect(avatar.dy, closeTo(18, 0.1));
    expect(tester.getTopLeft(find.text('A commit')).dx, wide.width);

    await render(rows.first, wide);
    expect(find.text('NJ'), findsNothing);
    await render(rows.last, GraphGeometry.fit(24, 380));
    expect(tester.getCenter(find.text('NJ')), avatar);
    expect(tester.takeException(), isNull);
  });

  testWidgets('tracks reach each edge without covering adjacent rows', (
    tester,
  ) async {
    final row = layout([
      commit('top', ['middle']),
      commit('middle', ['bottom']),
    ])[1];

    for (final scale in [1.0, 1.5, 1.8]) {
      final recorder = ui.PictureRecorder();
      final canvas = Canvas(recorder)
        ..scale(scale)
        ..translate(0, 36);
      final painter = GraphPainter(
        row: row,
        geometry: GraphGeometry.fit(1, 200),
        head: false,
      );
      painter.paint(canvas, const Size(200, 36));
      final picture = recorder.endRecording();
      final width = (200 * scale).ceil();
      final rgba = await tester.runAsync(() async {
        final image = await picture.toImage(width, (108 * scale).ceil());
        final bytes = await image.toByteData(
          format: ui.ImageByteFormat.rawRgba,
        );
        image.dispose();

        return bytes!;
      });
      picture.dispose();

      int alpha(int y) =>
          rgba!.getUint8(4 * (y * width + (20 * scale).floor()) + 3);

      expect(alpha((36 * scale).floor() - 1), 0);
      expect(alpha((36 * scale).ceil()), 255);
      expect(alpha((72 * scale).floor() - 1), 255);
      expect(alpha((72 * scale).ceil()), 0);
    }
  });
}
