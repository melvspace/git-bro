import 'dart:convert';
import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';

final repositoryProvider = FutureProvider.autoDispose
    .family<Repository, (String, int)>(
      (ref, key) => Repository.open(key.$1, limit: key.$2),
    );

class GitError implements Exception {
  const GitError(this.message);

  final String message;

  @override
  String toString() => message;
}

class Git {
  const Git(this.root);

  final String root;

  Future<String> run(
    List<String> args, {
    String? input,
    Set<int> allowed = const {0},
  }) async {
    final process = await Process.start(
      'git',
      ['--no-pager', '--literal-pathspecs', '-c', 'color.ui=false', ...args],
      workingDirectory: root,
      environment: {
        'GIT_TERMINAL_PROMPT': '0',
        'GIT_EDITOR': 'true',
        'GIT_OPTIONAL_LOCKS': '0',
      },
    );
    const decoder = Utf8Decoder(allowMalformed: true);
    final output = process.stdout.transform(decoder).join();
    final errors = process.stderr.transform(decoder).join();

    if (input != null) process.stdin.add(utf8.encode(input));

    await process.stdin.close();
    final code = await process.exitCode;
    final message = (await errors).trim();
    final result = await output;

    if (!allowed.contains(code)) {
      throw GitError(message.isEmpty ? result.trim() : message);
    }

    return result;
  }

  Future<String> diff(Change change) async {
    if (change.status == '?') {
      return run(
        ['diff', '--no-ext-diff', '--no-index', '--', '/dev/null', change.path],
        allowed: {0, 1},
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
    ]);
  }

  Future<String> stage(Change change) => run([
    if (change.staged) ...['reset', '-q'] else 'add',
    '--',
    change.path,
  ]);

  Future<String> applyLines(String diff, Set<int> selected) => run([
    'apply',
    '--cached',
    '--whitespace=nowarn',
    '-',
  ], input: selectedPatch(diff, selected));
}

typedef Change = ({String path, String status, bool staged});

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

class Repository extends Git {
  Repository._(super.root);

  late final String branch;
  final commits = <Commit>[];
  final refs = <String, String>{};
  final stashes = <String, String>{};
  final changes = <Change>[];
  String? operation;
  String? upstream;

  static Future<Repository> open(String directory, {int limit = 500}) async {
    final path = await Git(directory).run(['rev-parse', '--show-toplevel']);
    final repo = Repository._(path.replaceFirst(RegExp(r'\r?\n$'), ''));
    final current = await repo.run(['branch', '--show-current']);
    repo.branch = current.trim().isEmpty ? 'Detached HEAD' : current.trim();
    final results = await Future.wait([
      repo.run(['status', '--porcelain=v1', '-uall', '-z', '--no-renames']),
      repo.run([
        'log',
        '--all',
        '--topo-order',
        '--max-count=$limit',
        '--format=%H%x00%P%x00%an%x00%as%x00%s',
        '-z',
      ]),
      repo.run([
        'for-each-ref',
        '--format=%(refname)%00%(objectname)%00%(*objectname)%00%(upstream:short)%00%(symref)',
        'refs/heads',
        'refs/remotes',
        'refs/tags',
      ]),
      repo.run(['stash', 'list', '--format=%gd%x00%gs']),
      repo.run(['rev-parse', '--absolute-git-dir']),
    ]);

    for (final entry in results[0].split('\x00').where((e) => e.isNotEmpty)) {
      const conflicts = {'DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU'};

      if (conflicts.contains(entry.substring(0, 2))) {
        repo.changes.add((
          path: entry.substring(3),
          status: 'U',
          staged: false,
        ));

        continue;
      }

      for (final i in [0, 1]) {
        if (entry[i] == ' ' || (i == 0 && entry[i] == '?')) continue;

        repo.changes.add((
          path: entry.substring(3),
          status: entry[i],
          staged: i == 0,
        ));
      }
    }

    final fields = results[1].split('\x00');

    for (var i = 0; i + 4 < fields.length; i += 5) {
      repo.commits.add(Commit(fields.sublist(i, i + 5)));
    }

    for (final line in const LineSplitter().convert(results[2])) {
      final parts = line.split('\x00');

      if (parts.last.isNotEmpty) continue;

      repo.refs[parts.first] = parts[2].isEmpty ? parts[1] : parts[2];

      if (parts.first == 'refs/heads/${repo.branch}' && parts[3].isNotEmpty) {
        repo.upstream = parts[3];
      }
    }

    for (final line in const LineSplitter().convert(results[3])) {
      final parts = line.split('\x00');
      repo.stashes[parts.first] = parts.last;
    }

    for (final marker in ['rebase-merge', 'rebase-apply', 'MERGE_HEAD']) {
      final type = await FileSystemEntity.type('${results[4].trim()}/$marker');

      if (type != FileSystemEntityType.notFound) {
        repo.operation = marker == 'MERGE_HEAD' ? 'merge' : 'rebase';
        break;
      }
    }

    return repo;
  }
}

// Keep skipped deletions as context and omit skipped insertions. Recompute
// destination offsets using only the changes included in the new patch.
String selectedPatch(String diff, Set<int> selected) {
  final lines = diff.split('\n')..removeLast();
  final start = lines.indexWhere((s) => s.startsWith('@@ '));

  if (start < 0 || !diff.endsWith('\n')) throw const GitError('No text hunk');

  final patch = StringBuffer(lines.take(start).join('\n'))..writeln();
  var delta = 0;
  var i = start;

  while (i < lines.length) {
    final match = RegExp(r'^@@ -(\d+)(?:,(\d+))? ').firstMatch(lines[i++])!;
    final oldStart = int.parse(match[1]!);
    final oldCount = int.parse(match[2] ?? '1');
    final body = StringBuffer();
    var changed = false;
    var count = oldCount;

    while (i < lines.length && !lines[i].startsWith('@@ ')) {
      final included = selected.contains(i);
      final line = lines[i++];

      if (line.startsWith('+') || line.startsWith('-')) {
        if (!included) {
          if (line.startsWith('-')) body.writeln(' ${line.substring(1)}');

          continue;
        }

        changed = true;
        count += line.startsWith('+') ? 1 : -1;
      }

      body.writeln(line);
    }

    if (!changed) continue;

    final target =
        oldStart + delta + (oldCount == 0 ? 1 : 0) - (count == 0 ? 1 : 0);
    patch.writeln('@@ -$oldStart,$oldCount +$target,$count @@');
    patch.write(body);
    delta += count - oldCount;
  }

  return patch.toString();
}
