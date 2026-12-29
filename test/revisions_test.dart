import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/repository.dart';
import 'package:git_bro/revisions.dart';

import 'git_fixture.dart';

Future<Repository> diverged() async {
  final git = await fixture();
  await git.run(['switch', '-c', 'feature/foo/bar']);
  await File('${git.root}/topic').writeAsString('topic\n');
  await git.run(['add', '--', 'topic']);
  await git.run(['commit', '-m', 'Topic']);
  await git.run(['switch', 'main']);
  await git.run(['commit', '--allow-empty', '-m', 'Main']);

  return Repository.open(git.root);
}

RevisionAction between(Repository repo, RevisionOperation kind) {
  final source = Revision.ref(repo, 'refs/heads/feature/foo/bar');
  final target = Revision.ref(repo, 'refs/heads/main');

  return revisionActions(
    source,
    target,
  ).singleWhere((action) => action.kind == kind);
}

void main() {
  test(
    'merge targets the receiving branch, rebase moves the dragged branch',
    () async {
      final repo = await diverged();
      final merge = between(repo, RevisionOperation.merge);
      final rebase = between(repo, RevisionOperation.rebase);
      expect(merge.switches, isFalse);
      expect(merge.checkout, 'main');
      expect(rebase.switches, isTrue);
      expect(rebase.checkout, 'feature/foo/bar');

      await rebase.run();
      final updated = await Repository.open(repo.root);
      expect(updated.branch, 'feature/foo/bar');
      expect(
        updated.commits.first.parents.single,
        repo.refs['refs/heads/main'],
      );
      expect(updated.refs['refs/heads/main'], repo.head);

      final fastForward = between(updated, RevisionOperation.merge);
      expect(fastForward.switches, isTrue);
      await fastForward.run();
      final merged = await Repository.open(repo.root);
      expect(merged.branch, 'main');
      expect(merged.head, updated.head);
    },
  );

  test(
    'a worktree created after a drop prevents the checkout and rebase',
    () async {
      final repo = await diverged();
      final rebase = between(repo, RevisionOperation.rebase);
      final dir = await Directory.systemTemp.createTemp('trees ');
      addTearDown(() => dir.delete(recursive: true));
      final path = '${dir.path}/linked copy';
      await repo.run(['worktree', 'add', path, 'feature/foo/bar']);

      final owner = await rebase.run();

      expect(owner!.path, await Directory(path).resolveSymbolicLinks());
      expect((await repo.run(['branch', '--show-current'])).trim(), 'main');
      expect(
        (await Git(path).run(['rev-parse', 'HEAD'])).trim(),
        rebase.source.id,
      );
      expect((await repo.run(['rev-parse', 'HEAD'])).trim(), repo.head);
    },
  );

  test(
    'squash stages without committing and refuses dirty tracked changes',
    () async {
      final repo = await diverged();
      await between(repo, RevisionOperation.squash).run();
      final after = await Repository.open(repo.root);
      expect(after.tree.staged.single.path, 'topic');
      expect(after.head, repo.head);

      await expectLater(
        between(after, RevisionOperation.rebase).run(),
        throwsA(isA<GitError>()),
      );
      expect((await Repository.open(repo.root)).branch, 'main');
    },
  );

  test('rejects stale refs and drags across repositories', () async {
    final repo = await diverged();
    final other = await diverged();
    final target = Revision.ref(repo, 'refs/heads/main');
    expect(revisionActions(target, target), isEmpty);
    expect(
      revisionActions(Revision.commit(other, other.commits.first), target),
      isEmpty,
    );

    await repo.run(['commit', '--allow-empty', '-m', 'Changed externally']);
    await expectLater(
      between(repo, RevisionOperation.merge).run(),
      throwsA(isA<GitError>()),
    );
  });

  test('cherry-picks a dropped single-parent commit', () async {
    final repo = await diverged();
    final topic = repo.commits.firstWhere((c) => c.subject == 'Topic');
    final actions = revisionActions(
      Revision.commit(repo, topic),
      Revision.ref(repo, 'refs/heads/main'),
    );
    await actions
        .singleWhere((a) => a.kind == RevisionOperation.cherryPick)
        .run();
    final after = await Repository.open(repo.root);

    expect(await repo.run(['show', 'HEAD:topic']), 'topic\n');
    expect(after.head, isNot(topic.id));
    expect(after.branch, 'main');
  });

  test(
    'push uses the precise destination ref on a local bare remote',
    () async {
      final repo = await diverged();
      final remote = await Directory.systemTemp.createTemp('remote-');
      addTearDown(() => remote.delete(recursive: true));
      await Git(remote.path).run(['init', '--bare']);
      await repo.run(['remote', 'add', 'mirror', remote.path]);
      await repo.run(['push', 'mirror', 'HEAD~1:refs/heads/test/destination']);
      final loaded = await Repository.open(repo.root);
      final plan = revisionActions(
        Revision.ref(loaded, 'refs/heads/feature/foo/bar'),
        Revision.ref(loaded, 'refs/remotes/mirror/test/destination'),
      );
      await plan.singleWhere((a) => a.kind == RevisionOperation.push).run();
      final tip = await Git(remote.path)
          .run(['rev-parse', 'refs/heads/test/destination']);

      expect(tip.trim(), repo.refs['refs/heads/feature/foo/bar']);
      expect((await Repository.open(repo.root)).branch, 'main');
    },
  );

  test(
    'publishes a new branch to a named remote and counts divergence',
    () async {
      final git = await fixture();
      final remote = await Directory.systemTemp.createTemp('remote-');
      addTearDown(() => remote.delete(recursive: true));
      await Git(remote.path).run(['init', '--bare']);
      await git.run(['remote', 'add', 'mirror', remote.path]);
      final repo = await Repository.open(git.root);
      final plan = BranchPush(
        source: Revision.ref(repo, repo.currentRef!),
        remote: 'mirror',
        branch: 'published/topic',
        track: true,
      );
      await plan.run();
      await git.run(['commit', '--allow-empty', '-m', 'Ahead']);
      final ahead = await Repository.open(git.root);

      expect(ahead.ahead, 1);
      expect(ahead.behind, 0);
      expect(ahead.tracking[ahead.currentRef], (
        remote: 'mirror',
        branch: 'published/topic',
      ));
      expect(ahead.upstream, 'mirror/published/topic');

      await git.run([
        'update-ref',
        '-d',
        'refs/remotes/mirror/published/topic',
      ]);
      expect((await Repository.open(git.root)).upstreamGone, isTrue);
    },
  );

  test('parses binary counts and preserves tabs in paths', () {
    final files = parseStats('2\t3\tpath\tname\x00-\t-\timage\x00');
    expect(files.first.path, 'path\tname');
    expect(files.first.added, 2);
    expect(files.first.removed, 3);
    expect(files.last.added, isNull);
  });
}
