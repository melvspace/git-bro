import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/repository.dart';

Future<Git> fixture() async {
  final dir = await Directory.systemTemp.createTemp('git-bro-');
  addTearDown(() => dir.delete(recursive: true));
  final git = Git(dir.path);
  await git.run(['init', '-b', 'main']);
  await git.run(['config', 'user.name', 'Test']);
  await git.run(['config', 'user.email', 'test@example.invalid']);
  await git.run(['config', 'commit.gpgsign', 'false']);
  await git.run(['config', 'core.autocrlf', 'false']);
  await File('${git.root}/file name').writeAsString('a\nb\nc\n');
  await git.run(['add', '.']);
  await git.run(['commit', '-m', 'Initial content']);

  return git;
}
