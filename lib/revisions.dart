import 'repository.dart';
import 'worktree.dart';

class Revision {
  Revision.ref(this.repo, String name)
    : ref = name,
      id = repo.refs[name]!,
      merge = false;

  Revision.commit(this.repo, Commit commit)
    : ref = null,
      id = commit.id,
      merge = commit.parents.length > 1;

  final Repository repo;
  final String? ref;
  final String id;
  final bool merge;

  String get label => ref?.split('/').skip(2).join('/') ?? id.substring(0, 8);
  bool get local => ref?.startsWith('refs/heads/') ?? false;
  bool get remote => ref?.startsWith('refs/remotes/') ?? false;
  bool get tag => ref?.startsWith('refs/tags/') ?? false;
  bool get current => local && ref == repo.currentRef;

  bool accepts(Revision source) =>
      repo == source.repo && (source.ref != ref || source.id != id);

  Future<void> checkTip() async {
    if (ref == null) return;

    final tip = await repo.run(['rev-parse', '--verify', '$ref^{commit}']);

    if (tip.trim() != id) {
      throw GitError(
        '$label changed since it was loaded. Refresh and try again.',
      );
    }
  }
}

class BranchPush {
  const BranchPush({
    required this.source,
    required this.remote,
    required this.branch,
    this.track = false,
  });

  final Revision source;
  final String remote, branch;
  final bool track;

  List<String> get command => [
    'push',
    '--no-follow-tags',
    if (track) '--set-upstream',
    '--',
    remote,
    '${source.ref}:refs/heads/$branch',
  ];

  Future<void> run() async {
    final repo = source.repo;

    if (!source.local ||
        !repo.remotes.contains(remote) ||
        branch.isEmpty ||
        branch.startsWith('-')) {
      throw const GitError(
        'Choose a local branch and a valid remote destination.',
      );
    }

    await source.checkTip();
    final validated = await repo.run(['check-ref-format', '--branch', branch]);

    if (validated.trimRight() != branch) {
      throw const GitError('Enter the literal destination branch name.');
    }

    await repo.run(command);
  }
}

enum RevisionOperation { merge, squash, rebase, cherryPick, push, compare }

class RevisionAction {
  RevisionAction({
    required this.kind,
    required this.source,
    required this.target,
    required this.title,
    required this.description,
    this.checkout,
    this.command = const [],
  });

  final RevisionOperation kind;
  final Revision source, target;
  final String title, description;
  final List<String> command;
  final String? checkout;

  bool get switches => checkout != null && checkout != source.repo.branch;

  // An occupied checkout needs navigation before the user can run this action.
  Future<Worktree?> run() async {
    final repo = source.repo;

    if (command.isEmpty || !target.accepts(source)) {
      throw const GitError('No valid Git operation selected.');
    }

    await Future.wait([source.checkTip(), target.checkTip()]);

    if (checkout != null) {
      final current = await repo.run(['branch', '--show-current']);

      if (current.trim() != (repo.currentRef == null ? '' : repo.branch)) {
        throw const GitError(
          'The current branch changed. Refresh before continuing.',
        );
      }

      final status = await repo.run(['status', '--porcelain', '-uno']);

      if (status.isNotEmpty || !repo.canIntegrate) {
        throw const GitError(
          'Finish the current operation or commit or stash changes first.',
        );
      }

      if (switches) {
        final owner = await repo.switchOrLocate('refs/heads/$checkout');

        if (owner != null) return owner;
      }
    }

    await repo.run(command);

    return null;
  }
}

List<RevisionAction> revisionActions(Revision source, Revision target) {
  if (!target.accepts(source)) return [];

  final actions = <RevisionAction>[];
  final from = source.label;
  final to = target.label;
  final repo = source.repo;
  final different = source.id != target.id;

  void add(
    RevisionOperation kind,
    String title,
    String description, {
    String? checkout,
    List<String> command = const [],
  }) {
    actions.add(
      RevisionAction(
        kind: kind,
        source: source,
        target: target,
        title: title,
        description: description,
        checkout: checkout,
        command: command,
      ),
    );
  }

  if (source.local && target.remote) {
    final remote = repo.remotes
        .where((name) => to.startsWith('$name/'))
        .firstOrNull;

    if (remote != null) {
      final branch = to.substring(remote.length + 1);
      add(
        RevisionOperation.push,
        'Push $from to $to',
        'Update this remote branch without force pushing.',
        command: BranchPush(
          source: source,
          remote: remote,
          branch: branch,
        ).command,
      );
    }
  }

  if (different && repo.canIntegrate) {
    if (target.local) {
      if (source.ref != null) {
        add(
          RevisionOperation.merge,
          'Merge $from into $to',
          'Bring the source history into $to.',
          checkout: to,
          command: ['merge', '--no-edit', source.ref!],
        );
        add(
          RevisionOperation.squash,
          'Squash $from into $to',
          'Stage the combined changes on $to for review before committing.',
          checkout: to,
          command: ['merge', '--squash', source.ref!],
        );
      } else if (!source.merge) {
        add(
          RevisionOperation.cherryPick,
          'Cherry-pick $from onto $to',
          'Copy this commit onto $to.',
          checkout: to,
          command: ['cherry-pick', source.id],
        );
      }
    }

    if (source.local || (source.remote && target.local)) {
      final moving = source.local ? source : target;
      final base = source.local ? target : source;
      add(
        RevisionOperation.rebase,
        'Rebase ${moving.label} onto ${base.label}',
        'Rewrite the commits on ${moving.label} using ${base.label} as their base.',
        checkout: moving.label,
        command: ['rebase', '--no-autostash', base.ref ?? base.id],
      );
    }
  }

  add(
    RevisionOperation.compare,
    'Compare $to with $from',
    'Review files changed from $to to $from.',
  );

  return actions;
}

typedef FileStat = ({String path, int? added, int? removed});

List<FileStat> parseStats(String output) {
  final stats = <FileStat>[];

  for (final record in output.split('\x00')) {
    if (record.isEmpty) continue;

    final first = record.indexOf('\t');
    final second = record.indexOf('\t', first + 1);

    if (first < 1 || second < 0) {
      throw const GitError('Invalid Git file statistics.');
    }

    stats.add((
      path: record.substring(second + 1),
      added: int.tryParse(record.substring(0, first)),
      removed: int.tryParse(record.substring(first + 1, second)),
    ));
  }

  return stats;
}
