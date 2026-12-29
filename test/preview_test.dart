import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/repository.dart';

void main() {
  test(
    'large previews drain Git output before reporting the size limit',
    () async {
      final path = await Directory.systemTemp.createTemp('preview');
      addTearDown(() => path.delete(recursive: true));
      final git = Git(path.path);
      await git.run(['init']);
      await File('${path.path}/big').writeAsString('abcdefghij\n' * 500000);

      await expectLater(
        git.diff((path: 'big', status: '?', staged: false)),
        throwsA(
          isA<GitError>().having(
            (e) => e.message,
            'message',
            contains('4 MiB'),
          ),
        ),
      );
    },
  );
}
