import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/repository.dart';

void main() {
  test('opens a nested folder on an unborn branch', () async {
    final directory = await Directory.systemTemp.createTemp('git bro ');
    addTearDown(() => directory.delete(recursive: true));

    final result = await Process.run('git', [
      'init',
      '--initial-branch=trunk',
      directory.path,
    ]);
    expect(result.exitCode, 0);

    final child = await Directory('${directory.path}/nested').create();
    final repository = await Repository.open(child.path);

    expect(repository.root, await directory.resolveSymbolicLinks());
    expect(repository.branch, 'trunk');
  });

  test('reports Git errors outside a repository', () async {
    final directory = await Directory.systemTemp.createTemp('nonrepo');
    addTearDown(() => directory.delete(recursive: true));

    await expectLater(
      Repository.open(directory.path),
      throwsA(isA<GitError>()),
    );
  });

  test('parses each porcelain path once including conflicts and control characters', () {
    final tree = WorkingTree.parse(
      'AD src/new.dart\x00MM src/partial.dart\x00UU merge.txt\x00?? tab\tand\nnewline\x00',
    );

    expect(tree.count, 4);
    expect(tree.staged.map((c) => c.status), ['A', 'M']);
    expect(tree.unstaged.map((c) => c.status), ['D', 'M', 'U', '?']);
    expect(tree.unstaged.last.path, 'tab\tand\nnewline');
    expect(tree.hasConflicts, isTrue);
    expect(() => WorkingTree.parse(' M incomplete'), throwsA(isA<GitError>()));
  });
}
