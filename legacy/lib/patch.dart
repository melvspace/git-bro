typedef DiffRow = ({int? left, int? right});
typedef Numbers = ({int? before, int? after});

class Hunk {
  Hunk(this.header, RegExpMatch match)
    : before = int.parse(match[1]!),
      removed = int.parse(match[2] ?? '1'),
      after = int.parse(match[3]!),
      added = int.parse(match[4] ?? '1');

  final int header, before, removed, after, added;
  final changes = <int>[];
  int end = 0;
}

class Patch {
  Patch(String diff) {
    final header = RegExp(r'^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@');
    var start = 0;
    var before = 0;
    var after = 0;
    var files = 0;
    Hunk? current;
    var safe = diff.endsWith('\n') && !diff.contains('\uFFFD');

    while (start < diff.length) {
      final next = diff.indexOf('\n', start);
      final end = next < 0 ? diff.length : next;
      final index = lines.length;

      if (index >= 50000 || end - start > 10000) {
        truncated = true;
        break;
      }

      final line = diff.substring(start, end);
      lines.add(line);
      start = end + 1;
      final match = header.firstMatch(line);

      if (line.startsWith('diff --git ')) {
        files++;
        current = null;
      }

      if (match != null) {
        current = Hunk(index, match);
        hunks[index] = current;
        before = current.before;
        after = current.after;
      }

      if (line.startsWith('\\') || line.contains('Subproject commit ')) {
        safe = false;
      }

      if (current == null || match != null || line.startsWith('\\')) {
        numbers.add((before: null, after: null));
        continue;
      }

      final minus = line.startsWith('-');
      final plus = line.startsWith('+');

      if (minus || plus) {
        current.changes.add(index);
        plus ? insertions++ : deletions++;
      }

      numbers.add((
        before: plus ? null : before++,
        after: minus ? null : after++,
      ));
      current.end = index + 1;
    }

    selectable = safe && !truncated && files == 1 && hunks.isNotEmpty;
    startIndex = files == 1 && hunks.isNotEmpty ? hunks.keys.first : 0;
  }

  final lines = <String>[];
  final numbers = <Numbers>[];
  final hunks = <int, Hunk>{};
  int insertions = 0;
  int deletions = 0;
  bool truncated = false;
  late final int startIndex;
  late final bool selectable;
  late final split = _split();

  bool changed(int i) {
    final n = numbers[i];

    return (n.before == null) != (n.after == null);
  }

  List<DiffRow> _split() {
    final rows = <DiffRow>[];
    var i = startIndex;

    while (i < lines.length) {
      if (!changed(i)) {
        rows.add((left: i, right: i));
        i++;
        continue;
      }

      final removed = i;

      while (i < lines.length && changed(i) && lines[i].startsWith('-')) {
        i++;
      }

      final added = i;

      while (i < lines.length && changed(i) && lines[i].startsWith('+')) {
        i++;
      }

      for (var j = 0; removed + j < added || added + j < i; j++) {
        rows.add((
          left: removed + j < added ? removed + j : null,
          right: added + j < i ? added + j : null,
        ));
      }
    }

    return rows;
  }

  // The index is the baseline in both directions. Keep its unselected
  // lines as context and recompute offsets only from selected changes.
  String selection(Set<int> selected, {bool reverse = false}) {
    if (!selectable || selected.isEmpty || !selected.every(changed)) {
      throw const FormatException(
        'Select complete lines in a single text diff.',
      );
    }

    final patch = StringBuffer();

    for (final line in lines.take(startIndex)) {
      if (line.startsWith('old mode ') || line.startsWith('new mode ')) {
        continue;
      }

      patch.writeln(line);
    }

    var delta = 0;

    for (final hunk in hunks.values) {
      if (!hunk.changes.any(selected.contains)) continue;

      final source = reverse ? hunk.after : hunk.before;
      final count = reverse ? hunk.added : hunk.removed;
      final body = StringBuffer();
      var resultCount = count;

      for (var i = hunk.header + 1; i < hunk.end; i++) {
        final line = lines[i];

        if (changed(i)) {
          final fromIndex = line.startsWith(reverse ? '+' : '-');

          if (!selected.contains(i)) {
            if (fromIndex) body.writeln(' ${line.substring(1)}');

            continue;
          }

          resultCount += fromIndex ? -1 : 1;
        }

        body.writeln(line);
      }

      final target =
          source + delta + (count == 0 ? 1 : 0) - (resultCount == 0 ? 1 : 0);
      final baseRange = '$source,$count';
      final resultRange = '$target,$resultCount';
      patch.writeln(
        reverse
            ? '@@ -$resultRange +$baseRange @@'
            : '@@ -$baseRange +$resultRange @@',
      );
      patch.write(body);
      delta += resultCount - count;
    }

    return patch.toString();
  }
}
