import 'dart:io';

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/conflict_view.dart';
import 'package:git_bro/diff.dart';
import 'package:git_bro/history.dart';
import 'package:git_bro/main.dart';
import 'package:git_bro/preferences.dart';
import 'package:git_bro/refs.dart';
import 'package:git_bro/repository.dart';
import 'package:git_bro/tabs.dart';
import 'package:headless/ui_kit.dart';
import 'package:integration_test/integration_test.dart';
import 'package:path/path.dart' as p;

import '../test/git_fixture.dart';

final _graph = find.byType(History);
final _sidebar = find.byType(ReferencePanel);

Finder _label(Finder area, String name) =>
    find.descendant(of: area, matching: find.text(name));

extension on WidgetTester {
  Future<void> waitUntil(bool Function() ready, String description) async {
    final time = Stopwatch()..start();

    while (!ready()) {
      if (time.elapsed > const Duration(seconds: 15)) {
        fail('Timed out waiting for $description');
      }

      await pump(const Duration(milliseconds: 50));
    }

    await pumpAndSettle();
  }

  Future<void> waitForRepo(
    bool Function(Repository) ready,
    String description,
  ) => waitUntil(
    () => _graph.evaluate().length == 1 && ready(widget<History>(_graph).repo),
    description,
  );

  Future<Preferences> openRepository(Git git) async {
    final prefs = Preferences.memory();
    final root = await Directory(git.root).resolveSymbolicLinks();

    await pumpWidget(
      ProviderScope(
        overrides: [preferencesProvider.overrideWithValue(prefs)],
        child: GitBro(initial: root),
      ),
    );
    await waitForRepo((r) => p.equals(r.root, root), 'the repository');

    return prefs;
  }

  Future<void> doubleClick(Finder target) async {
    await tap(target, kind: PointerDeviceKind.mouse);
    await pump(const Duration(milliseconds: 75));
    await tap(target, kind: PointerDeviceKind.mouse);
    await pump(const Duration(milliseconds: 100));
  }
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'branch gestures reuse linked worktrees and create local tracking branches',
    (tester) async {
      final git = await fixture();
      final parent = await Directory.systemTemp.createTemp('worktree ');
      addTearDown(() => parent.delete(recursive: true));
      final other = Git(p.join(parent.path, 'linked checkout'));
      await git.run(['branch', 'free']);
      await git.run(['worktree', 'add', '-b', 'linked', other.root]);
      await other.run(['commit', '--allow-empty', '-m', 'Linked checkout']);
      await git.run(['remote', 'add', 'origin', git.root]);
      await git.run([
        'update-ref',
        'refs/remotes/origin/feature/review',
        'main',
      ]);
      await git.run(['update-ref', 'refs/remotes/origin/linked', 'linked']);
      await git.run(['branch', '--set-upstream-to=origin/linked', 'linked']);
      final linkedHead = await other.run(['rev-parse', 'HEAD']);
      final prefs = await tester.openRepository(git);
      final refFilter = find.descendant(
        of: _sidebar,
        matching: find.byType(TextField),
      );
      final remoteBadge = tester.renderObject<RenderParagraph>(
        _label(_graph, 'origin/linked'),
      );
      expect(remoteBadge.didExceedMaxLines, isFalse);

      await tester.tap(
        _label(_sidebar, 'linked').last,
        buttons: kSecondaryMouseButton,
      );
      await tester.pumpAndSettle();
      expect(find.text('Open worktree'), findsOneWidget);
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();

      await tester.doubleClick(_label(_graph, 'linked'));
      await tester.waitForRepo((r) => r.branch == 'linked', 'linked checkout');
      expect(TabSession(prefs).paths, hasLength(2));
      await tester.tap(_label(_sidebar, 'main').first);
      await tester.waitForRepo((r) => r.branch == 'main', 'primary checkout');

      await tester.tap(refFilter);
      await tester.enterText(refFilter, 'origin/linked');
      await tester.pumpAndSettle();
      await tester.doubleClick(_label(_sidebar, 'linked'));
      await tester.waitForRepo((r) => r.branch == 'linked', 'tracked checkout');
      expect(TabSession(prefs).paths, hasLength(2));
      await tester.doubleClick(_label(_sidebar, 'main').last);
      await tester.waitForRepo((r) => r.branch == 'main', 'the original tab');
      expect(
        tester.widget<TextField>(refFilter).controller!.text,
        'origin/linked',
      );
      await tester.tap(find.byTooltip('Clear ref filter'));
      await tester.pumpAndSettle();

      await tester.doubleClick(_label(_sidebar, 'free'));
      await tester.waitForRepo((r) => r.branch == 'free', 'free branch');
      await tester.doubleClick(_label(_graph, 'main'));
      await tester.waitForRepo((r) => r.branch == 'main', 'main branch');

      await tester.tap(refFilter);
      await tester.enterText(refFilter, 'origin/feature/review');
      await tester.pumpAndSettle();
      await tester.doubleClick(_label(_sidebar, 'review'));
      await tester.pumpAndSettle();
      expect(find.text('feature/review'), findsOneWidget);
      await tester.tap(find.text('Create and switch'));
      await tester.waitForRepo(
        (r) =>
            r.branch == 'feature/review' &&
            r.upstream == 'origin/feature/review',
        'the new tracking branch',
      );

      expect(TabSession(prefs).paths, hasLength(2));
      expect(await other.run(['rev-parse', 'HEAD']), linkedHead);
      expect((await other.run(['branch', '--show-current'])).trim(), 'linked');
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets(
    'stage a hunk, commit, drag a branch and complete a conflicted merge',
    (tester) async {
      final git = await fixture();
      final file = File(p.join(git.root, 'file name'));
      await git.run(['switch', '-c', 'topic']);
      await file.writeAsString('a\ntopic\nc\n');
      await git.run(['commit', '-am', 'Feature']);
      await git.run(['switch', 'main']);
      await file.writeAsString('a\nmain\nc\n');
      await tester.openRepository(git);

      await tester.tap(find.text('file name'));
      await tester.waitUntil(
        () => find.byType(DiffView).evaluate().isNotEmpty,
        'the working diff',
      );
      await tester.tap(find.text('Select hunk'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Stage 2 lines'));
      await tester.waitForRepo((r) => r.tree.staged.length == 1, 'staging');
      expect(await git.run(['show', ':file name']), 'a\nmain\nc\n');

      final editor = find.byWidgetPredicate(
        (w) => w is TextField && w.decoration?.hintText == 'Commit message',
      );
      await tester.enterText(editor, 'Main edit');
      await tester.pumpAndSettle();
      await tester.tap(find.text('Commit'));
      await tester.waitForRepo(
        (r) =>
            r.tree.count == 0 && r.commits.any((c) => c.subject == 'Main edit'),
        'the commit',
      );

      final drag = await tester.startGesture(
        tester.getCenter(_label(_graph, 'topic')),
        kind: PointerDeviceKind.mouse,
      );
      await drag.moveBy(const Offset(20, 0));
      await tester.pump();
      await drag.moveTo(tester.getCenter(_label(_graph, 'main')));
      await tester.pump(const Duration(milliseconds: 600));
      expect(find.byType(DragLabel), findsNothing);
      await drag.up();
      await tester.pumpAndSettle();
      await tester.tap(find.text('Merge into target…'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Merge'));
      await tester.waitForRepo((r) => r.tree.hasConflicts, 'a merge conflict');

      await tester.tap(find.text('file name'));
      await tester.waitUntil(
        () => find.byType(ConflictView).evaluate().isNotEmpty,
        'the conflict resolver',
      );
      await tester.tap(find.text('Keep incoming'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Save and stage'));
      await tester.waitForRepo(
        (r) => !r.tree.hasConflicts && r.operation == 'merge',
        'the staged resolution',
      );
      await tester.tap(find.text('Continue merge'));
      await tester.waitForRepo(
        (r) => r.operation == null && r.tree.count == 0,
        'a clean working tree',
      );

      final parents = await git.run(['log', '-1', '--format=%P']);
      expect(parents.trim().split(' '), hasLength(2));
      expect(await file.readAsString(), 'a\ntopic\nc\n');
      await tester.pumpWidget(const SizedBox());
    },
  );
}
