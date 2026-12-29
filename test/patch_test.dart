import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/patch.dart';
import 'package:git_bro/repository.dart';

import 'git_fixture.dart';

void main() {
  test('aligns old and new line numbers and groups replacements', () {
    final patch = Patch(
      'diff --git a/file b/file\n--- a/file\n+++ b/file\n'
      '@@ -4,3 +4,4 @@\n a\n-b\n+c\n+d\n e\n',
    );
    expect(patch.insertions, 2);
    expect(patch.deletions, 1);
    expect(patch.numbers[5], (before: 5, after: null));
    expect(patch.numbers[8], (before: 6, after: 7));
    expect(patch.split[2], (left: 5, right: 6));
    expect(patch.split[3], (left: null, right: 7));
    expect(patch.hunks.values.single.changes, [5, 6, 7]);
    expect(() => patch.selection({4}), throwsFormatException);
  });

  test('partial unstage reverses selected lines in the index only', () async {
    final git = await fixture();
    final file = File('${git.root}/file name');
    await file.writeAsString('a\nnew\nc\nlast\n');
    await git.run(['add', '.']);
    await file.writeAsString('a\nnew\nc\nlast\nworking\n');
    final repo = await Repository.open(git.root);
    final staged = repo.tree.staged.single;
    final diff = await repo.diff(staged);
    final lines = diff.split('\n');

    await repo.applyLines(
      diff,
      {
        lines.indexOf('-b'),
        lines.indexOf('+new'),
      },
      change: staged,
    );
    expect(await git.run(['show', ':file name']), 'a\nb\nc\nlast\n');
    expect(await file.readAsString(), 'a\nnew\nc\nlast\nworking\n');
  });

  test('independent hunk offsets survive insertions and deletions', () async {
    final git = await fixture();
    final file = File('${git.root}/file name');
    final original = List.generate(40, (i) => 'row $i\n').join();
    await file.writeAsString(original);
    await git.run(['commit', '-am', 'Many lines']);
    final edited = original
        .replaceFirst('row 2\n', 'start\nextra\n')
        .replaceFirst('row 18\n', '')
        .replaceFirst('row 34\n', 'end\n');
    await file.writeAsString(edited);
    final repo = await Repository.open(git.root);
    final change = repo.tree.unstaged.single;
    final diff = await repo.diff(change);
    final hunks = Patch(diff).hunks.values.toList();

    expect(hunks, hasLength(3));
    await repo.applyLines(
      diff,
      {
        ...hunks.first.changes,
        ...hunks.last.changes,
      },
      change: change,
    );
    final index = await git.run(['show', ':file name']);
    expect(index, edited.replaceFirst('row 19\n', 'row 18\nrow 19\n'));
    expect(await file.readAsString(), edited);

    final staged = (await Repository.open(git.root)).tree.staged.single;
    final stagedDiff = await git.diff(staged);
    final selected = Patch(stagedDiff).hunks.values.last.changes.toSet();
    await git.applyLines(
      stagedDiff,
      selected,
      change: staged,
    );
    expect(
      await git.run(['show', ':file name']),
      original.replaceFirst('row 2\n', 'start\nextra\n'),
    );
  });

  test('rejects stale changes and incomplete patches', () async {
    final git = await fixture();
    final file = File('${git.root}/file name');
    await file.writeAsString('edited\n');
    final repo = await Repository.open(git.root);
    final change = repo.tree.unstaged.single;
    final diff = await repo.diff(change);
    final selected = Patch(diff).hunks.values.single.changes.toSet();
    await file.writeAsString('external edit');

    await expectLater(
      git.applyLines(
        diff,
        selected,
        change: change,
      ),
      throwsA(isA<GitError>()),
    );
    expect(await git.run(['show', ':file name']), 'a\nb\nc\n');
    expect(Patch(await git.diff(change)).selectable, isFalse);
    expect(Patch('abc' * 10000).truncated, isTrue);
    expect(Patch('$diff$diff').selectable, isFalse);
  });
}
