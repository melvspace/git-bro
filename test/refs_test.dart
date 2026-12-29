import 'dart:io';

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/preferences.dart';
import 'package:git_bro/refs.dart';
import 'package:git_bro/repository.dart';
import 'package:git_bro/worktree.dart';

import 'git_fixture.dart';

void main() {
  testWidgets('large sections scroll and resize without losing headers', (
    tester,
  ) async {
    final repo = (await tester.runAsync(() async {
      final git = await fixture();

      return Repository.open(git.root);
    }))!;
    final prefs = Preferences.memory();
    repo.worktrees.add(
      const Worktree(
        path: '/linked',
        head: '12345678',
        ref: 'refs/heads/new',
      ),
    );
    repo.remotes.add('origin');
    repo.stashes['stash@{0}'] = 'Local edits';

    for (var i = 0; i < 300; i++) {
      repo.refs['refs/heads/topic-$i'] = 'commit';
      repo.refs['refs/remotes/origin/remote-$i'] = 'commit';
      repo.refs['refs/tags/release-$i'] = 'commit';
    }

    Future<void> start() async {
      await tester.pumpWidget(const SizedBox());
      await tester.pumpWidget(
        ProviderScope(
          overrides: [preferencesProvider.overrideWithValue(prefs)],
          child: MaterialApp(
            home: Scaffold(
              body: SizedBox(
                width: 240,
                child: ReferencePanel(
                  repo: repo,
                  onChanges: () {},
                  onDrop: (_, _, _) {},
                  onRef: (_) {},
                  onMenu: (_, _) {},
                  onStash: (_, _) {},
                  changesSelected: true,
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    Finder body(RefGroup group) => find.byKey(ValueKey('body:${group.prefix}'));

    double offset(RefGroup group) => tester
        .state<ScrollableState>(
          find.descendant(of: body(group), matching: find.byType(Scrollable)),
        )
        .position
        .pixels;

    List<Offset> headers() => [
      for (final group in RefGroup.values)
        tester.getCenter(find.text(group.label.toUpperCase()).hitTestable()),
    ];

    await start();
    await tester.tap(find.text('origin'));
    await tester.pumpAndSettle();
    final before = headers();
    expect(before, hasLength(5));

    await tester.sendEventToBinding(
      PointerScrollEvent(
        position: tester.getCenter(body(RefGroup.tag)),
        scrollDelta: const Offset(0, 180),
      ),
    );
    await tester.pumpAndSettle();
    final scrolled = offset(RefGroup.tag);
    expect(scrolled, greaterThan(0));
    expect(offset(RefGroup.local), 0);
    expect(offset(RefGroup.remote), 0);
    expect(headers(), before);

    await tester.tap(find.text('TAGS'));
    await tester.pumpAndSettle();
    expect(body(RefGroup.tag), findsNothing);
    expect(headers(), hasLength(5));
    await tester.tap(find.text('TAGS'));
    await tester.pumpAndSettle();
    expect(offset(RefGroup.tag), scrolled);
    await tester.enterText(find.byType(TextField), 'release-299');
    await tester.pumpAndSettle();
    expect(find.text('release-299').hitTestable(), findsWidgets);
    await tester.tap(find.byTooltip('Clear ref filter'));
    await tester.pumpAndSettle();
    expect(offset(RefGroup.tag), scrolled);

    double localHeight() => tester.getSize(body(RefGroup.local)).height;

    final initial = localHeight();
    final split = find.byKey(const ValueKey('split:refs/heads'));
    await tester.drag(split, const Offset(0, 25));
    await tester.pumpAndSettle();
    final manual = localHeight();
    expect(manual, closeTo(initial + 25, 0.1));
    expect(headers(), hasLength(5));
    await start();
    expect(localHeight(), closeTo(manual, 0.1));
    await tester.tap(split);
    await tester.pump(const Duration(milliseconds: 75));
    await tester.tap(split);
    await tester.pumpAndSettle();
    expect(localHeight(), closeTo(initial, 0.1));

    tester.view.physicalSize = const Size(540, 282);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpAndSettle();
    expect(headers(), hasLength(5));
    await tester.tap(find.text('TAGS'));
    await tester.pumpAndSettle();
    expect(body(RefGroup.tag), findsOneWidget);
    expect(headers(), hasLength(5));
    expect(tester.takeException(), isNull);
  });

  test('keeps namespace and folder boundaries for repeated names', () {
    final tree = RefTree([
      'refs/heads/feature/foo/bar',
      'refs/heads/feature/foo/baz',
      'refs/remotes/origin/feature/foo/bar',
      'refs/tags/feature/foo/bar',
    ], {});
    final visible = tree.visible({
      'refs/heads',
      'refs/heads/feature',
      'refs/heads/feature/foo',
      'refs/remotes',
      'refs/tags',
    });

    expect(
      visible.where((n) => n.name == 'bar').single.path,
      'refs/heads/feature/foo/bar',
    );
    expect(visible.first.count, 2);
    expect(visible.where((n) => n.name == 'feature'), hasLength(2));
    expect(visible.firstWhere((n) => n.name == 'foo').count, 2);
    expect(
      tree.visible({}, searching: true).where((n) => n.name == 'bar'),
      hasLength(3),
    );
  });

  test('keeps empty and slash-named remotes as publish targets', () {
    final tree = RefTree(
      ['refs/remotes/team/one/feature/foo'],
      {},
      remotes: ['team/one', 'empty'],
    );
    final rows = tree.visible({'refs/remotes', 'refs/remotes/team/one'});
    final remotes = rows.where((node) => node.remoteRoot);
    expect(remotes.map((node) => node.name), ['team/one', 'empty']);
    expect(remotes.last.folder, isTrue);
    expect(rows.any((node) => node.name == 'feature'), isTrue);
  });

  testWidgets(
    'single-click reveals a ref, double-click activates it, and worktrees open directly',
    (tester) async {
      final repo = await tester.runAsync(() async {
        final git = await fixture();
        final folder = await Directory.systemTemp.createTemp('trees ');
        addTearDown(() => folder.delete(recursive: true));
        await git.run([
          'worktree',
          'add',
          '-b',
          'topic',
          '${folder.path}/linked copy',
        ]);
        await git.run(['tag', 'release']);

        return Repository.open(git.root);
      });
      final revealed = <String>[];
      final activated = <String>[];
      final opened = <String>[];

      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            home: Scaffold(
              body: ReferencePanel(
                repo: repo!,
                onChanges: () {},
                onDrop: (_, _, _) {},
                onRef: revealed.add,
                onBranch: activated.add,
                onWorktree: (tree) => opened.add(tree.path),
                onMenu: (_, _) {},
                onStash: (_, _) {},
                changesSelected: true,
              ),
            ),
          ),
        ),
      );

      final topic = find.text('topic');
      expect(topic, findsNWidgets(2));
      await tester.tap(topic.first);
      expect(opened.single, repo.checkoutFor('refs/heads/topic')!.path);

      await tester.tap(topic.last);
      await tester.pump(const Duration(milliseconds: 350));
      expect(revealed, ['refs/heads/topic']);
      expect(activated, isEmpty);

      await tester.tap(topic.last);
      await tester.pump(const Duration(milliseconds: 80));
      await tester.tap(topic.last);
      await tester.pump(const Duration(milliseconds: 350));
      expect(activated, ['refs/heads/topic']);
      expect(revealed, hasLength(1));

      await tester.tap(find.text('release'));
      expect(revealed.last, 'refs/tags/release');
      expect(activated, hasLength(1));
    },
  );

  testWidgets(
    'reveals current branch, filters closed folders and remembers expansion',
    (tester) async {
      final repo = await tester.runAsync(() async {
        final git = await fixture();
        await git.run(['switch', '-c', 'feature/foo/bar']);
        await git.run(['branch', 'feature/other/bar']);

        return Repository.open(git.root);
      });
      final actions = <String>[];
      final container = ProviderContainer();
      addTearDown(container.dispose);

      Widget panel() => UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          home: Scaffold(
            body: SizedBox(
              width: 220,
              child: ReferencePanel(
                repo: repo!,
                onChanges: () {},
                onDrop: (_, _, _) {},
                onRef: actions.add,
                onMenu: (ref, _) => actions.add(ref),
                onStash: (stash, _) => actions.add(stash),
                changesSelected: true,
              ),
            ),
          ),
        ),
      );

      await tester.pumpWidget(panel());
      await tester.tap(find.text('bar'));
      expect(actions.single, 'refs/heads/feature/foo/bar');
      await tester.tap(find.text('feature'));
      await tester.pumpAndSettle();
      expect(find.text('bar'), findsNothing);

      await tester.enterText(find.byType(TextField), 'OTHER/bar');
      await tester.pumpAndSettle();
      await tester.tap(find.text('bar'));
      expect(actions.last, 'refs/heads/feature/other/bar');

      await tester.tap(find.byTooltip('Clear ref filter'));
      await tester.pumpAndSettle();
      expect(find.text('bar'), findsNothing);
      await tester.pumpWidget(const SizedBox());
      await tester.pumpWidget(panel());
      expect(find.text('foo'), findsNothing);
      expect(find.text('feature'), findsOneWidget);
    },
  );
}
