import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/refs.dart';
import 'package:git_bro/repository.dart';

import 'workflows_test.dart' show fixture;

void main() {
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
