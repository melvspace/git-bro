import 'dart:convert';
import 'dart:io';
import 'dart:isolate';
import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path/path.dart' as p;

import 'patch.dart';
import 'worktree.dart';

final repositoryProvider = FutureProvider.autoDispose
    .family<Repository, (String, int)>((ref, key) async {
      final repo = await Repository.open(key.$1, limit: key.$2);

      if (!p.equals(key.$1, repo.root)) {
        throw GitError('The repository at ${key.$1} is no longer available.');
      }

      return repo;
    }, retry: (_, _) => null);

class GitError implements Exception {
  const GitError(this.message);

  final String message;

  @override
  String toString() => message;
}

class Git {
  const Git(this.root);

  final String root;

  Future<Process> _start(List<String> args) => Process.start(
    'git',
    ['--no-pager', '--literal-pathspecs', '-c', 'color.ui=false', ...args],
    workingDirectory: root,
    environment: {
      'GIT_TERMINAL_PROMPT': '0',
      'GIT_EDITOR': 'true',
      'GIT_OPTIONAL_LOCKS': '0',
    },
  );

  Future<String> run(
    List<String> args, {
    String? input,
    Set<int> allowed = const {0},
    bool preview = false,
  }) async {
    final process = await _start(args);
    const decoder = Utf8Decoder(allowMalformed: true);
    final output = preview
        ? _preview(process.stdout)
        : process.stdout.transform(decoder).join();
    final errors = process.stderr.transform(decoder).join();

    if (input != null) process.stdin.add(utf8.encode(input));

    final (code, result, stderr, _) = await (
      process.exitCode,
      output,
      errors,
      process.stdin.close(),
    ).wait;

    if (!allowed.contains(code)) {
      final message = stderr.trim();

      throw GitError(
        message.isEmpty ? result?.trim() ?? 'Git failed' : message,
      );
    }

    if (result == null) {
      throw const GitError(
        'This diff exceeds the 4 MiB preview limit. Review it in your editor.',
      );
    }

    return result;
  }

  Future<String?> _preview(Stream<List<int>> chunks) async {
    const limit = 4 * 1024 * 1024;
    final result = BytesBuilder(copy: false);
    var size = 0;

    await for (final chunk in chunks) {
      size += chunk.length;

      if (size <= limit) result.add(chunk);
    }

    return size > limit
        ? null
        : utf8.decode(result.takeBytes(), allowMalformed: true);
  }

  Future<List<Worktree>> listWorktrees() async {
    final data = await run(['worktree', 'list', '--porcelain', '-z']);

    return Worktree.parse(data);
  }

  // Never force a second checkout of an occupied branch. Recheck at switch
  // time because a worktree may have been created since the last refresh.
  Future<Worktree?> switchOrLocate(String ref) async {
    const prefix = 'refs/heads/';

    if (!ref.startsWith(prefix)) throw const GitError('Select a local branch.');

    Future<Worktree?> owner() async {
      final worktrees = await listWorktrees();

      return worktrees.where((tree) => tree.ref == ref).firstOrNull;
    }

    final existing = await owner();

    if (existing != null) return existing;

    try {
      await run(['switch', '--no-guess', '--', ref.substring(prefix.length)]);
    } on GitError {
      final checkout = await owner();

      if (checkout != null) return checkout;

      rethrow;
    }

    return null;
  }

  Future<String> diff(Change change) async {
    if (change.status == '?') {
      return run(
        ['diff', '--no-ext-diff', '--no-index', '--', '/dev/null', change.path],
        allowed: {0, 1},
        preview: true,
      );
    }

    return run([
      'diff',
      '--no-ext-diff',
      '--no-textconv',
      '--no-relative',
      '--src-prefix=a/',
      '--dst-prefix=b/',
      '--unified=3',
      '--no-renames',
      if (change.staged) '--cached',
      '--',
      change.path,
    ], preview: true);
  }

  Future<String> stage(Change change) => stageFiles([change]);

  Future<String> stageFiles(List<Change> files) {
    if (files.isEmpty || files.any((c) => c.staged != files.first.staged)) {
      throw const GitError('Select files from one side of the index.');
    }

    return run([
      if (files.first.staged) ...['reset', '-q'] else 'add',
      '--pathspec-from-file=-',
      '--pathspec-file-nul',
    ], input: files.map((c) => '${c.path}\x00').join());
  }

  Future<String> applyLines(
    String original,
    Set<int> selected, {
    Change? change,
  }) async {
    if (change != null && await diff(change) != original) {
      throw const GitError(
        'The file or index changed. Reopen the diff and review your selection.',
      );
    }

    final reverse = change?.staged ?? false;
    final patch = Patch(original).selection(selected, reverse: reverse);

    return run([
      'apply',
      '--cached',
      if (reverse) '--reverse',
      '--whitespace=nowarn',
      '-',
    ], input: patch);
  }
}

typedef Change = ({String path, String status, bool staged});

class WorkingTree {
  WorkingTree.parse(String status) {
    const conflicts = {'DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU'};
    var start = 0;

    while (start < status.length) {
      final end = status.indexOf('\x00', start);

      if (end < start + 4) {
        throw const GitError('Incomplete git status record.');
      }

      final xy = status.substring(start, start + 2);
      final path = status.substring(start + 3, end);
      start = end + 1;
      count++;

      if (conflicts.contains(xy)) {
        unstaged.add((path: path, status: 'U', staged: false));
        hasConflicts = true;

        continue;
      }

      if (xy[0] != ' ' && xy[0] != '?') {
        staged.add((path: path, status: xy[0], staged: true));
      }

      if (xy[1] != ' ') {
        unstaged.add((path: path, status: xy[1], staged: false));
      }
    }
  }

  final staged = <Change>[];
  final unstaged = <Change>[];
  bool hasConflicts = false;
  int count = 0;
}

class Commit {
  Commit(List<String> fields)
    : id = fields[0],
      parents = fields[1].split(' ').where((s) => s.isNotEmpty).toList(),
      author = fields[2],
      date = fields[3],
      subject = fields[4];

  final String id, author, date, subject;
  final List<String> parents;
}

typedef LogPage = ({List<Commit> commits, int? next});

class LogRequest {
  const LogRequest(
    this.root, {
    this.offset = 0,
    this.limit = pageSize,
    this.query = '',
    this.revision,
    this.tips,
    this.matchingRefs = const {},
  });

  static const pageSize = 500;

  final String root, query;
  final int offset, limit;
  final String? revision;
  final Set<String>? tips;
  final Set<String> matchingRefs;

  Future<LogPage> load() => Isolate.run(_read);

  Future<LogPage> _read() async {
    final filter = query.trim().toLowerCase();
    final starts = revision == null ? tips : null;

    if (starts != null && starts.isEmpty) {
      return (commits: <Commit>[], next: null);
    }

    final process = await Git(root)._start([
      'log',
      '--no-show-signature',
      '--no-notes',
      '--no-decorate',
      '--topo-order',
      '--skip=$offset',
      if (filter.isEmpty) '--max-count=${limit + 1}',
      '--format=%H%x00%P%x00%an%x00%as%x00%s',
      if (revision != null)
        revision!
      else if (starts != null)
        '--stdin'
      else ...[
        '--branches',
        '--tags',
        '--remotes',
        '--ignore-missing',
        'HEAD',
      ],
      '--',
    ]);
    const decoder = Utf8Decoder(allowMalformed: true);
    final errors = process.stderr.transform(decoder).join();
    final lines = process.stdout
        .transform(decoder)
        .transform(const LineSplitter());
    final commits = <Commit>[];
    var cursor = offset;
    int? next;

    if (starts != null) process.stdin.writeln(starts.join('\n'));

    await process.stdin.close();

    try {
      await for (final line in lines) {
        final fields = line.split('\x00');

        if (fields.length < 5) continue;

        final matches =
            filter.isEmpty ||
            fields[0].startsWith(filter) ||
            matchingRefs.contains(fields[0]) ||
            fields[2].toLowerCase().contains(filter) ||
            fields[4].toLowerCase().contains(filter);

        if (matches && commits.length == limit) {
          // Keep the index of the first matching commit we did not consume.
          next = cursor;
          break;
        }

        if (matches) commits.add(Commit(fields));

        cursor++;
      }
    } finally {
      if (next != null) process.kill();
    }

    final code = await process.exitCode;
    final error = await errors;

    if (next == null && code != 0) throw GitError(error.trim());

    return (commits: commits, next: next);
  }
}

class Repository extends Git {
  Repository._(super.root);

  late final String branch;
  late final LogPage firstPage;
  late final Set<String> historyTips;
  List<Commit> get commits => firstPage.commits;
  final refs = <String, String>{};
  final stashes = <String, String>{};
  late final WorkingTree tree;
  Iterable<Change> get changes => tree.staged.followedBy(tree.unstaged);
  bool get hasMore => firstPage.next != null;
  String? operation;
  String? upstream;
  final tracking = <String, ({String remote, String branch})>{};
  int ahead = 0;
  int behind = 0;
  bool upstreamGone = false;
  String? head;
  final remotes = <String>[];
  late final List<Worktree> worktrees;

  Worktree? checkoutFor(String ref) =>
      worktrees.where((tree) => tree.ref == ref).firstOrNull;

  List<String> trackingBranches(String remoteRef) => [
    for (final entry in tracking.entries)
      if ('refs/remotes/${entry.value.remote}/${entry.value.branch}' ==
          remoteRef)
        entry.key,
  ];

  String? get currentRef =>
      branch == 'Detached HEAD' ? null : 'refs/heads/$branch';
  bool get canIntegrate => operation == null && !tree.hasConflicts;

  // Transfer ownership of the parsed snapshot back to the UI isolate. Large
  // index updates can contain tens of thousands of paths in a single status.
  static Future<Repository> open(
    String directory, {
    int limit = LogRequest.pageSize,
  }) => Isolate.run(() => _read(directory, limit));

  static Future<Repository> _read(String directory, int limit) async {
    final path = await Git(directory).run(['rev-parse', '--show-toplevel']);
    final repo = Repository._(path.replaceFirst(RegExp(r'\r?\n$'), ''));
    await Future.wait<void>([
      repo._readHistory(limit),
      repo
          .run(['status', '--porcelain=v1', '-uall', '-z', '--no-renames'])
          .then((raw) {
            repo.tree = WorkingTree.parse(raw);
          }),
      repo.run(['stash', 'list', '--format=%gd%x00%gs']).then((raw) {
        for (final line in const LineSplitter().convert(raw)) {
          final parts = line.split('\x00');
          repo.stashes[parts.first] = parts.last;
        }
      }),
      repo
          .run(['rev-parse', '--absolute-git-dir'])
          .then((path) => repo._readOperation(path.trimRight())),
      repo.run(['branch', '--show-current']).then((raw) {
        repo.branch = raw.trim().isEmpty ? 'Detached HEAD' : raw.trim();
      }),
      repo.run(['remote']).then((raw) {
        repo.remotes.addAll(const LineSplitter().convert(raw));
        repo.remotes.sort((a, b) => b.length.compareTo(a.length));
      }),
      repo.listWorktrees().then((items) {
        repo.worktrees = items;
      }),
    ]);

    return repo;
  }

  Future<void> _readHistory(int limit) async {
    await Future.wait<void>([
      _readRefs(),
      run(['rev-parse', '--verify', '--quiet', 'HEAD'], allowed: {0, 1}).then((
        raw,
      ) {
        head = raw.isEmpty ? null : raw.trim();
      }),
    ]);

    // Keep --skip relative to the same history even when another checkout
    // moves a branch between pages. Stdin also avoids command length limits.
    historyTips = {...refs.values, ?head};
    final request = LogRequest(
      root,
      limit: limit,
      tips: historyTips,
    );

    await Future.wait<void>([
      request._read().then((page) {
        firstPage = page;
      }),
      _readDivergence(),
    ]);
  }

  Future<void> _readRefs() async {
    final raw = await run([
      'for-each-ref',
      '--format=%(refname)%00%(objectname)%00%(*objectname)%00%(upstream:short)%00%(symref)%00%(HEAD)'
          '%00%(upstream:remotename)%00%(upstream:remoteref)',
      'refs/heads',
      'refs/remotes',
      'refs/tags',
    ]);

    for (final line in const LineSplitter().convert(raw)) {
      final parts = line.split('\x00');

      if (parts[4].isNotEmpty) continue;

      refs[parts.first] = parts[2].isEmpty ? parts[1] : parts[2];

      if (parts[5] == '*' && parts[3].isNotEmpty) {
        upstream = parts[3];
      }

      if (parts[6].isNotEmpty && parts[7].startsWith('refs/heads/')) {
        tracking[parts.first] = (
          remote: parts[6],
          branch: parts[7].substring('refs/heads/'.length),
        );
      }
    }
  }

  Future<void> _readDivergence() async {
    if (upstream == null) return;

    final counts = await run(
      ['rev-list', '--left-right', '--count', 'HEAD...@{upstream}', '--'],
      allowed: {0, 128},
    );
    final values = counts.trim().split('\t');

    if (values.length == 2) {
      ahead = int.parse(values.first);
      behind = int.parse(values.last);
    } else {
      upstreamGone = true;
    }
  }

  Future<void> _readOperation(String gitDir) async {
    const operations = {
      'rebase-merge': 'rebase',
      'rebase-apply': 'rebase',
      'MERGE_HEAD': 'merge',
      'CHERRY_PICK_HEAD': 'cherry-pick',
      'REVERT_HEAD': 'revert',
    };

    for (final marker in operations.keys) {
      final type = await FileSystemEntity.type('$gitDir/$marker');

      if (type != FileSystemEntityType.notFound) {
        operation = operations[marker];
        break;
      }
    }
  }
}
