import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/preferences.dart';
import 'package:git_bro/repository.dart';
import 'package:git_bro/tabs.dart';
import 'package:git_bro/worktree.dart';

import 'workflows_test.dart' show fixture;

void main() {
  test(
    'linked worktrees retain separate tabs, indexes, files and HEADs',
    () async {
      final main = await fixture();
      final directory = await Directory.systemTemp.createTemp(
        'worktree parent ',
      );
      addTearDown(() => directory.delete(recursive: true));
      final linkedPath = '${directory.path}/feature tree';
      await main.run(['worktree', 'add', '-b', 'feature/linked', linkedPath]);

      final mainFile = File('${main.root}/file name');
      final linkedFile = File('$linkedPath/file name');
      await mainFile.writeAsString('main edit\n');
      await linkedFile.writeAsString('linked edit\n');
      final before = await Repository.open(main.root);
      final linked = await Repository.open(linkedPath);

      expect(linked.root, await Directory(linkedPath).resolveSymbolicLinks());
      expect(linked.branch, 'feature/linked');
      expect(before.branch, 'main');
      expect(before.head, linked.head);

      final preferences = Preferences.memory();
      TabSession(preferences)
        ..select(before.root)
        ..select(linked.root);
      expect(TabSession(preferences).paths, [before.root, linked.root]);
      expect(TabSession(preferences).active, linked.root);

      await linked.stage(linked.tree.unstaged.single);
      expect(await main.run(['show', ':file name']), 'a\nb\nc\n');
      expect(await linked.run(['show', ':file name']), 'linked edit\n');
      await linked.run(['commit', '-m', 'Commit in linked worktree']);
      final after = await Repository.open(main.root);
      final updated = await Repository.open(linked.root);

      expect(after.head, before.head);
      expect(after.refs['refs/heads/feature/linked'], updated.head);
      expect(updated.head, isNot(before.head));
      expect(updated.tree.count, 0);
      expect(after.tree.staged, isEmpty);
      expect(after.tree.unstaged.single.path, 'file name');
      expect(await mainFile.readAsString(), 'main edit\n');
    },
  );

  test(
    'locates occupied branches created after a snapshot and switches free ones',
    () async {
      final git = await fixture();
      final dir = await Directory.systemTemp.createTemp('trees ');
      addTearDown(() => dir.delete(recursive: true));
      await git.run(['branch', 'occupied']);
      await git.run(['branch', 'free']);
      final repo = await Repository.open(git.root);
      expect(repo.checkoutFor('refs/heads/occupied'), isNull);
      await git.run(['worktree', 'add', '${dir.path}/linked copy', 'occupied']);
      final owner = await repo.switchOrLocate('refs/heads/occupied');

      expect(owner!.label, 'occupied');
      expect(
        owner.path,
        await Directory('${dir.path}/linked copy').resolveSymbolicLinks(),
      );
      expect((await Repository.open(git.root)).branch, 'main');
      expect(await repo.switchOrLocate('refs/heads/free'), isNull);
      expect((await Repository.open(git.root)).branch, 'free');
      expect((await Repository.open(owner.path)).branch, 'occupied');
    },
  );

  test('worktree parser retains unusual paths and detached, locked and stale states', () {
    final trees = Worktree.parse(
      'worktree /bare.git\x00bare\x00\x00'
      'worktree /a\nb c\x00HEAD 0123456789\x00detached\x00locked reason\x00\x00'
      'worktree /other\x00HEAD 1234567890\x00branch refs/heads/foo/bar\x00prunable missing\x00\x00',
    );

    expect(trees, hasLength(2));
    expect(trees.first.path, '/a\nb c');
    expect(trees.first.label, 'Detached 01234567');
    expect(trees.first.locked, isTrue);
    expect(trees.last.label, 'foo/bar');
    expect(trees.last.prunable, isTrue);
  });
}
