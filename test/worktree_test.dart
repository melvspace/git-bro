import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/preferences.dart';
import 'package:git_bro/repository.dart';
import 'package:git_bro/tabs.dart';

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
}
