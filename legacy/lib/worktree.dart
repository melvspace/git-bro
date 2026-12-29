import 'package:path/path.dart' as p;

class Worktree {
  const Worktree({
    required this.path,
    required this.head,
    this.ref,
    this.locked = false,
    this.prunable = false,
  });

  final String path, head;
  final String? ref;
  final bool locked, prunable;

  String get label =>
      ref?.replaceFirst('refs/heads/', '') ??
      (head.isEmpty ? p.basename(path) : 'Detached ${head.substring(0, 8)}');

  static List<Worktree> parse(String data) {
    final worktrees = <Worktree>[];

    for (final record in data.split('\x00\x00')) {
      if (!record.startsWith('worktree ')) continue;

      final fields = <String, String>{};

      for (final field in record.split('\x00')) {
        final i = field.indexOf(' ');

        if (i < 0) {
          fields[field] = '';
        } else {
          fields[field.substring(0, i)] = field.substring(i + 1);
        }
      }

      if (fields.containsKey('bare')) continue;

      worktrees.add(
        Worktree(
          path: fields['worktree']!,
          head: fields['HEAD'] ?? '',
          ref: fields['branch'],
          locked: fields.containsKey('locked'),
          prunable: fields.containsKey('prunable'),
        ),
      );
    }

    return worktrees;
  }
}
