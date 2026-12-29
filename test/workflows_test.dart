import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/history.dart';
import 'package:git_bro/repository.dart';
import 'package:git_bro/workspace.dart';

Future<Git> fixture() async {
  final dir = await Directory.systemTemp.createTemp('git-bro-');
  addTearDown(() => dir.delete(recursive: true));
  final git = Git(dir.path);
  await git.run(['init', '-b', 'main']);
  await git.run(['config', 'user.name', 'Test']);
  await git.run(['config', 'user.email', 'test@example.invalid']);
  await git.run(['config', 'commit.gpgsign', 'false']);
  await git.run(['config', 'core.autocrlf', 'false']);
  await File('${git.root}/file name').writeAsString('a\nb\nc\n');
  await git.run(['add', '.']);
  await git.run(['commit', '-m', 'Initial content']);

  return git;
}

void main() {
  test('partial staging keeps remaining edits in the working tree', () async {
    final git = await fixture();
    final file = File('${git.root}/file name');
    await file.writeAsString('a\nnew\nc\nlast\n');
    final repo = await Repository.open(git.root);
    final diff = await repo.diff(repo.changes.single);
    final lines = diff.split('\n');
    await repo.applyLines(diff, {lines.indexOf('-b'), lines.indexOf('+new')});

    expect(await git.run(['show', ':file name']), 'a\nnew\nc\n');
    expect(await file.readAsString(), 'a\nnew\nc\nlast\n');

    final updated = await Repository.open(git.root);
    expect(updated.changes, hasLength(2));
    await updated.stage(updated.changes.firstWhere((c) => c.staged));
    expect(await git.run(['show', ':file name']), 'a\nb\nc\n');
  });

  test('reads nested untracked files and applies literal paths', () async {
    final git = await fixture();
    final dir = await Directory('${git.root}/test').create();
    await File('${dir.path}/[a]').writeAsString('example\n');
    final repo = await Repository.open(git.root);
    final file = repo.changes.single;

    expect(file.path, 'test/[a]');
    expect(await repo.diff(file), contains('+example'));
    await repo.stage(file);
    expect(await git.run(['show', ':test/[a]']), 'example\n');
  });

  test('tracks merges, local refs, tags, stashes and graph lanes', () async {
    final git = await fixture();
    await git.run(['switch', '-c', 'topic']);
    await git.run(['commit', '--allow-empty', '-m', 'Topic']);
    await git.run(['switch', '--', 'main']);
    await git.run(['merge', '--no-ff', '--no-edit', 'refs/heads/topic']);
    await git.run(['tag', '--', 'v1']);
    final repo = await Repository.open(git.root);
    final rows = layout(repo.commits);

    expect(rows.first.after, hasLength(2));
    expect(rows.last.after, isEmpty);
    expect(repo.refs['refs/tags/v1'], repo.commits.first.id);
    expect(repo.commits.last.subject, 'Initial content');

    await File('${git.root}/file name').writeAsString('test');
    await git.run(['stash', 'push', '-u', '-m', 'Draft']);
    final stashed = await Repository.open(git.root);
    expect(stashed.stashes.values.single, contains('Draft'));
    expect(stashed.changes, isEmpty);
  });

  test('clones, pushes, fetches and pulls using a local remote', () async {
    final git = await fixture();
    final dir = await Directory.systemTemp.createTemp('git-bro-remote');
    addTearDown(() => dir.delete(recursive: true));
    final clone = Git(dir.path);
    await clone.run(['clone', '--', git.root, '.']);
    await clone.run(['switch', '-c', 'test']);
    await clone.run(['push', '-u', 'origin', 'HEAD']);
    await clone.run(['switch', 'main']);
    await git.run(['commit', '--allow-empty', '-m', 'Next']);
    await clone.run(['fetch', '--all']);
    await clone.run(['pull', '--ff-only']);
    final repo = await Repository.open(clone.root);

    expect(repo.upstream, 'origin/main');
    expect(repo.commits.first.subject, 'Next');
  });

  test('reports a conflict once and can abort a merge', () async {
    final git = await fixture();
    final file = File('${git.root}/file name');
    await git.run(['switch', '-c', 'topic']);
    await file.writeAsString('topic\n');
    await git.run(['commit', '-am', 'Topic']);
    await git.run(['switch', 'main']);
    await file.writeAsString('main\n');
    await git.run(['commit', '-am', 'Main']);
    await git.run(['merge', '--no-edit', 'topic'], allowed: {1});
    final repo = await Repository.open(git.root);

    expect(repo.operation, 'merge');
    expect(repo.changes.single.status, 'U');
    await git.run(['merge', '--abort']);
    expect(await file.readAsString(), 'main\n');
  });

  test('rebases a local branch and amends its message', () async {
    final git = await fixture();
    await git.run(['switch', '-c', 'topic']);
    await git.run(['commit', '--allow-empty', '-m', 'Topic']);
    await git.run(['switch', 'main']);
    await git.run(['commit', '--allow-empty', '-m', 'Main']);
    await git.run(['switch', 'topic']);
    await git.run(['rebase', 'refs/heads/main']);
    await git.run(['commit', '--amend', '--allow-empty', '-m', 'Revised']);
    final repo = await Repository.open(git.root);

    expect(repo.commits.first.subject, 'Revised');
    expect(repo.commits.first.parents.single, repo.refs['refs/heads/main']);
  });

  test('stages and unstages only the exact paths in a selection', () async {
    final git = await fixture();

    for (final name in ['-x', '[f]', 'f', 'white space']) {
      await File('${git.root}/$name').writeAsString('added\n');
    }

    final repo = await Repository.open(git.root);
    final files = repo.tree.unstaged.where((c) => c.path != 'f').toList();
    await git.stageFiles(files);
    final staged = await Repository.open(git.root);

    expect(staged.tree.staged, hasLength(3));
    expect(staged.tree.unstaged.single.path, 'f');
    await git.stageFiles(staged.tree.staged);
    expect((await Repository.open(git.root)).tree.staged, isEmpty);
  });

  test(
    'history includes detached HEAD but excludes internal snapshots',
    () async {
      final git = await fixture();
      await git.run(['switch', '--detach']);
      await git.run(['commit', '--allow-empty', '-m', 'Internal snapshot']);
      await git.run(['update-ref', 'refs/t3/snapshot', 'HEAD']);
      await git.run(['switch', '--detach', 'main']);
      await git.run(['commit', '--allow-empty', '-m', 'Detached']);
      final page = await Repository.open(git.root, limit: 1);
      final full = await Repository.open(git.root, limit: 2);

      expect(page.commits.single.subject, 'Detached');
      expect(page.hasMore, isTrue);
      expect(full.commits.last.subject, 'Initial content');
      expect(full.hasMore, isFalse);
    },
  );

  testWidgets('renders history and details in a desktop workspace', (
    tester,
  ) async {
    final repo = await tester.runAsync(() async {
      final git = await fixture();

      return Repository.open(git.root);
    });
    final key = (repo!.root, repo.commits.first.id);
    final details = await tester.runAsync(
      () async => [
        await repo.run(['show', '-s', '--format=%B', key.$2]),
        await repo.run([...showArgs(key.$2), '--name-only', '-z']),
      ],
    );

    tester.view.physicalSize = const Size(1280, 720);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          detailsProvider(key).overrideWith((_) async => details!),
          repositoryProvider((repo.root, 500)).overrideWith((_) async => repo),
        ],
        child: MaterialApp(
          home: Scaffold(body: Workspace(path: repo.root, active: true)),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Working tree clean'), findsOneWidget);
    await tester.tap(find.text('Initial content'));
    await tester.pumpAndSettle();
    expect(find.text('file name'), findsOneWidget);
    expect(find.text(repo.commits.first.id.substring(0, 12)), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}
