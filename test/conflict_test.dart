import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/conflict.dart';
import 'package:git_bro/repository.dart';

import 'workflows_test.dart' show fixture;

Future<Repository> conflicted() async {
  final git = await fixture();
  final file = File('${git.root}/file name');
  await git.run(['config', 'merge.conflictStyle', 'diff3']);
  await git.run(['switch', '-c', 'topic']);
  await file.writeAsString('a\nbranch\nc\n');
  await git.run(['commit', '-am', 'Branch']);
  await git.run(['switch', 'main']);
  await file.writeAsString('a\nmain\nc\n');
  await git.run(['commit', '-am', 'Main']);
  await git.run(['merge', 'topic'], allowed: {1});

  return Repository.open(git.root);
}

void main() {
  test(
    'preserves CRLF, multiple blocks, custom marker lengths and context',
    () {
      final doc = ConflictDocument(
        'first\r\n<<<<<<< HEAD\r\nleft\r\n||||||| base\r\nold\r\n=======\r\nright\r\n>>>>>>> topic\r\n'
        'middle\r\n<<<<<<<<< HEAD\r\nours\r\n=========\r\ntheirs\r\n>>>>>>>>> other\r\nend',
      );
      expect(doc.blocks, hasLength(2));
      expect(doc.blocks.first.line, 2);
      expect(doc.blocks.last.right, 'other');
      expect(
        doc.result([Resolution.both, Resolution.incoming]),
        'first\r\nleft\r\nright\r\nmiddle\r\ntheirs\r\nend',
      );
      expect(() => doc.result([Resolution.current]), throwsA(isA<GitError>()));
      expect(
        () => ConflictDocument('<<<<<<< HEAD\n'),
        throwsA(isA<GitError>()),
      );
    },
  );

  test(
    'saves a resolution, stages one file and continues a real merge',
    () async {
      final repo = await conflicted();
      final pending = await ConflictFile.read(repo, repo.changes.single);
      expect(pending!.document.blocks.single.current, 'main\n');
      expect(pending.document.blocks.single.incoming, 'branch\n');
      await pending.save([Resolution.incoming]);

      expect(await repo.run(['show', ':file name']), 'a\nbranch\nc\n');
      expect(await repo.run(['ls-files', '-u']), isEmpty);
      await repo.run(['merge', '--continue']);
      final after = await Repository.open(repo.root);
      expect(after.tree.count, 0);
      expect(after.commits.first.parents, hasLength(2));
    },
  );

  test('a concurrent editor change blocks saving and staging', () async {
    final repo = await conflicted();
    final pending = await ConflictFile.read(repo, repo.changes.single);
    await pending!.file.writeAsString('edited externally\n');
    await expectLater(
      pending.save([Resolution.current]),
      throwsA(isA<GitError>()),
    );
    expect(await pending.file.readAsString(), 'edited externally\n');
    expect(await repo.run(['ls-files', '-u']), isNotEmpty);
  });
}
