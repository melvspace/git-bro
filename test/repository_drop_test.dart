import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/repository_drop.dart';

void main() {
  test(
    'deduplicates dropped folders and files and ignores nonlocal paths',
    () async {
      final root = await Directory.systemTemp.createTemp('Git Bro drop ');
      addTearDown(() => root.delete(recursive: true));
      final metadata = await Directory('${root.path}/.git').create();
      final nested = await Directory('${root.path}/nested').create();
      final file = await File('${root.path}/file name').create();

      final paths = await droppedDirectories([
        root.path,
        metadata.path,
        nested.path,
        file.path,
        'https://example.invalid/repo',
        '${root.path}/missing',
      ]);

      expect(paths, {root.path, nested.path});
    },
  );
}
