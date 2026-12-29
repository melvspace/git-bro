import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/history.dart';
import 'package:git_bro/repository.dart';

import 'revisions_test.dart' show diverged;
import 'git_fixture.dart';

void main() {
  test('a moving branch cannot shift a page or disrupt a search', () async {
    final git = await fixture();

    for (final name in ['One', 'Two', 'Three']) {
      await git.run(['commit', '--allow-empty', '-m', name]);
    }

    final snapshot = await Repository.open(git.root, limit: 2);
    await git.run(['commit', '--allow-empty', '-m', 'New tip']);
    final more = await LogRequest(
      git.root,
      offset: snapshot.firstPage.next!,
      tips: snapshot.historyTips,
    ).load();
    final search = await LogRequest(
      git.root,
      query: 'New tip',
      tips: snapshot.historyTips,
    ).load();

    expect(
      [...snapshot.commits, ...more.commits].map((c) => c.subject),
      ['Three', 'Two', 'One', 'Initial content'],
    );
    expect(search.commits, isEmpty);
    expect((await Repository.open(git.root)).commits.first.subject, 'New tip');
  });

  test(
    'searches past the first page with no duplicates across sparse matches',
    () async {
      final git = await fixture();

      for (final title in ['First match', 'Other', 'Second match', 'Last']) {
        await git.run(['commit', '--allow-empty', '-m', title]);
      }

      final first = await LogRequest(
        git.root,
        query: 'MATCH',
        limit: 1,
      ).load();
      final second = await LogRequest(
        git.root,
        query: 'match',
        offset: first.next!,
        limit: 1,
      ).load();

      expect(first.commits.single.subject, 'Second match');
      expect(second.commits.single.subject, 'First match');
      expect(second.next, isNull);

      final author = await LogRequest(git.root, query: 'Test').load();
      expect(author.commits, hasLength(5));
      final id = author.commits.last.id;
      final hash = await LogRequest(git.root, query: id.substring(0, 9)).load();
      expect(hash.commits.single.id, id);

      final ref = await LogRequest(
        git.root,
        query: 'old/branch',
        matchingRefs: {id},
      ).load();
      expect(ref.commits.single.id, id);
    },
  );

  test(
    'pagination continues graph lanes and scopes history to older refs',
    () async {
      final repo = await diverged();
      await repo.run(['merge', '--no-ff', '--no-edit', 'feature/foo/bar']);
      final whole = await LogRequest(repo.root).load();
      final first = await LogRequest(repo.root, limit: 2).load();
      final second = await LogRequest(repo.root, offset: first.next!).load();
      final head = layout(first.commits);
      final tail = layout(second.commits, initial: head.last.after);
      final assembled = [...head, ...tail];

      for (final (i, row) in layout(whole.commits).indexed) {
        expect(assembled[i].commit.id, row.commit.id);
        expect(assembled[i].before, row.before);
        expect(assembled[i].after, row.after);
      }

      final branch = await LogRequest(
        repo.root,
        revision: repo.refs['refs/heads/feature/foo/bar'],
      ).load();
      expect(branch.commits.map((c) => c.subject), [
        'Topic',
        'Initial content',
      ]);
    },
  );
}
