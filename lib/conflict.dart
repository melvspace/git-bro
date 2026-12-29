import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:path/path.dart' as p;

import 'repository.dart';

enum Resolution { current, incoming, both }

class ConflictBlock {
  const ConflictBlock({
    required this.start,
    required this.end,
    required this.line,
    required this.current,
    required this.incoming,
    required this.left,
    required this.right,
  });

  final int start, end, line;
  final String current, incoming, left, right;

  String resolve(Resolution choice) => switch (choice) {
    Resolution.current => current,
    Resolution.incoming => incoming,
    Resolution.both => current + incoming,
  };
}

class ConflictDocument {
  ConflictDocument(this.text) {
    final opening = RegExp(r'^(<{3,})(?: (.*))?$');
    final lines = RegExp(r'[^\n]*(?:\n|$)').allMatches(text).toList();

    String line(int i) => lines[i][0]!.trimRight();

    for (var i = 0; i < lines.length; i++) {
      final match = opening.firstMatch(line(i));

      if (match == null) continue;

      final markerSize = match[1]!.length;
      final start = i;
      final separator = '=' * markerSize;
      final baseMarker = '|' * markerSize;
      final endMarker = '>' * markerSize;
      int? base;
      i++;

      while (i < lines.length && line(i) != separator) {
        final value = line(i);

        if (value == baseMarker || value.startsWith('$baseMarker ')) {
          base = i;
        }

        if (opening.hasMatch(value)) {
          throw const GitError(
            'Nested conflict markers require an external editor.',
          );
        }

        i++;
      }

      final middle = i;
      i++;

      while (i < lines.length &&
          line(i) != endMarker &&
          !line(i).startsWith('$endMarker ')) {
        if (opening.hasMatch(line(i))) {
          throw const GitError(
            'Nested conflict markers require an external editor.',
          );
        }

        i++;
      }

      if (i >= lines.length) {
        throw const GitError(
          'Incomplete conflict markers. Finish editing the file before staging.',
        );
      }

      final right = line(i).substring(markerSize).trim();
      blocks.add(
        ConflictBlock(
          start: lines[start].start,
          end: lines[i].end,
          line: start + 1,
          current: text.substring(
            lines[start].end,
            lines[base ?? middle].start,
          ),
          incoming: text.substring(lines[middle].end, lines[i].start),
          left: match[2] ?? 'Current',
          right: right.isEmpty ? 'Incoming' : right,
        ),
      );
    }
  }

  final String text;
  final blocks = <ConflictBlock>[];

  String result(List<Resolution> choices) {
    if (choices.length != blocks.length || choices.isEmpty) {
      throw const GitError('Choose a resolution for every conflict.');
    }

    final output = StringBuffer();
    var position = 0;

    for (final (i, block) in blocks.indexed) {
      output.write(text.substring(position, block.start));
      output.write(block.resolve(choices[i]));
      position = block.end;
    }

    output.write(text.substring(position));

    return output.toString();
  }
}

class ConflictFile {
  ConflictFile._({
    required this.git,
    required this.change,
    required this.file,
    required this.document,
    required this.entries,
    required this.original,
  });

  final Git git;
  final Change change;
  final File file;
  final ConflictDocument document;
  final String entries;
  final Uint8List original;

  static Future<String> _entries(Git git, Change change) =>
      git.run(['ls-files', '--unmerged', '-z', '--', change.path]);

  static Future<bool> _regular(File file) async {
    final type = await FileSystemEntity.type(file.path, followLinks: false);

    return type == FileSystemEntityType.file &&
        p.equals(await file.resolveSymbolicLinks(), file.absolute.path);
  }

  static Future<ConflictFile?> read(Git git, Change change) async {
    final file = File(p.join(git.root, change.path));

    if (change.status != 'U' ||
        !p.isWithin(git.root, file.path) ||
        !await _regular(file)) {
      return null;
    }

    if (await file.length() > 1024 * 1024) return null;

    final entries = await _entries(git, change);

    if (entries.isEmpty ||
        entries
            .split('\x00')
            .any((s) => s.isNotEmpty && !s.startsWith('100'))) {
      return null;
    }

    final bytes = await file.readAsBytes();

    if (bytes.contains(0)) return null;

    String text;

    try {
      text = utf8.decode(bytes);
    } on FormatException {
      return null;
    }

    final document = ConflictDocument(text);

    if (document.blocks.isEmpty) return null;

    return ConflictFile._(
      git: git,
      change: change,
      file: file,
      document: document,
      entries: entries,
      original: bytes,
    );
  }

  Future<void> save(List<Resolution> choices) async {
    final text = document.result(choices);
    final bom =
        original.length >= 3 &&
        original[0] == 0xef &&
        original[1] == 0xbb &&
        original[2] == 0xbf;
    final bytes = utf8.encode(bom ? '\uFEFF$text' : text);

    if (!await _regular(file)) throw const GitError('The conflict file moved.');

    final temp = await file.parent.createTemp('.git-bro-');

    try {
      final copy = await file.copy(p.join(temp.path, 'result'));
      await copy.writeAsBytes(bytes, flush: true);

      if (await _entries(git, change) != entries ||
          !await _regular(file) ||
          !listEquals(original, await file.readAsBytes())) {
        throw const GitError(
          'Conflict changed externally. Reopen the file to review it.',
        );
      }

      await copy.rename(file.path);
    } finally {
      await temp.delete(recursive: true);
    }

    await git.stage(change);
  }
}
