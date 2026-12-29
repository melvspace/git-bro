import 'dart:io';

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/changes.dart';
import 'package:git_bro/history.dart';
import 'package:git_bro/main.dart';
import 'package:git_bro/preferences.dart';
import 'package:git_bro/repository.dart';
import 'package:git_bro/tabs.dart';
import 'package:path/path.dart' as p;

import 'workflows_test.dart' show fixture;

void main() {
  final a = p.join(Directory.systemTemp.path, 'project A');
  final b = p.join(Directory.systemTemp.path, 'project B');
  final c = p.join(Directory.systemTemp.path, 'project C');

  test('remembers order, active tab, Home and closes without duplicates', () {
    final prefs = Preferences.memory();
    final session = TabSession(prefs)
      ..select(a)
      ..select(b)
      ..select(c)
      ..select(b)
      ..move(2, 0);

    expect(session.paths, [c, a, b]);
    expect(TabSession(prefs).active, b);
    expect(TabSession(prefs).paths, [c, a, b]);
    expect(session.adjacent(1), c);

    session.close(b);
    expect(TabSession(prefs).active, a);
    session.select(null);
    expect(TabSession(prefs).active, isNull);
    expect(TabSession(prefs).paths, [c, a]);
  });

  testWidgets(
    'restored worktree tabs show branch names without loading each index',
    (tester) async {
      final repo = (await tester.runAsync(() async {
        final git = await fixture();
        final trees = await Directory.systemTemp.createTemp('trees ');
        addTearDown(() => trees.delete(recursive: true));
        await git.run([
          'worktree',
          'add',
          '-b',
          'feature/docs',
          p.join(trees.path, 'opaque-folder'),
        ]);

        return Repository.open(git.root);
      }))!;
      final linked = repo.worktrees.last;
      final prefs = Preferences.memory({
        'session': [repo.root, repo.root, linked.path],
      });
      final reads = <String>[];

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            preferencesProvider.overrideWithValue(prefs),
            for (final path in [repo.root, linked.path])
              repositoryProvider((path, LogRequest.pageSize))
                  .overrideWith((_) async {
                    reads.add(path);

                    return repo;
                  }),
          ],
          child: const GitBro(),
        ),
      );
      await tester.pumpAndSettle();

      final tabs = find.byType(RepositoryTabs);
      expect(
        find.descendant(of: tabs, matching: find.text('feature/docs')),
        findsOneWidget,
      );
      expect(find.text('opaque-folder'), findsNothing);
      expect(reads, [repo.root]);
    },
  );

  testWidgets(
    'shortcuts reach the active tab on launch, after Escape and after switching',
    (tester) async {
      final repo = await tester.runAsync(() async {
        final git = await fixture();

        return Repository.open(git.root);
      });
      final prefs = Preferences.memory({
        'session': [a, a, b],
      });
      final reads = <String>[];
      final modifier = Platform.isMacOS
          ? LogicalKeyboardKey.metaLeft
          : LogicalKeyboardKey.controlLeft;

      Future<void> shortcut(LogicalKeyboardKey key) async {
        await tester.sendKeyDownEvent(modifier);
        await tester.sendKeyEvent(key);
        await tester.sendKeyUpEvent(modifier);
        await tester.pumpAndSettle();
      }

      bool focused(Type panel) {
        final field = find.descendant(
          of: find.byType(panel),
          matching: find.byType(TextField),
        );

        return tester.widget<TextField>(field.first).focusNode!.hasFocus;
      }

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            preferencesProvider.overrideWithValue(prefs),
            for (final path in [a, b])
              repositoryProvider((path, 500)).overrideWith((_) async {
                reads.add(path);

                return repo!;
              }),
          ],
          child: const GitBro(),
        ),
      );
      await tester.pumpAndSettle();

      await shortcut(LogicalKeyboardKey.keyF);
      expect(focused(History), isTrue);
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      expect(focused(History), isFalse);

      await shortcut(LogicalKeyboardKey.keyP);
      expect(focused(ChangePanes), isTrue);
      await tester.tap(find.text('project B'));
      await tester.pumpAndSettle();
      await shortcut(LogicalKeyboardKey.keyF);
      expect(focused(History), isTrue);
      expect(reads, [a, b]);

      await tester.sendKeyEvent(LogicalKeyboardKey.f5);
      await tester.pumpAndSettle();
      expect(reads, [a, b, b]);
    },
  );

  testWidgets(
    'restores only the active workspace and lazily loads missing tabs',
    (tester) async {
      final prefs = Preferences.memory({
        'session': [b, a, b],
      });
      final reads = <String>[];
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            preferencesProvider.overrideWithValue(prefs),
            for (final path in [a, b])
              repositoryProvider((path, 500)).overrideWith((_) async {
                reads.add(path);

                throw GitError('Unavailable $path');
              }),
          ],
          child: const GitBro(),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Unavailable $b'), findsOneWidget);
      expect(reads, [b]);

      await tester.sendKeyDownEvent(LogicalKeyboardKey.controlLeft);
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.controlLeft);
      await tester.pumpAndSettle();
      expect(find.text('Unavailable $a'), findsOneWidget);
      expect(TabSession(prefs).active, a);
      expect(reads, [b, a]);

      await tester.tap(find.byTooltip('Close tab').first);
      await tester.pumpAndSettle();
      expect(TabSession(prefs).paths, [b]);
      expect(find.text('Retry'), findsOneWidget);
    },
  );

  testWidgets('reorders repository tabs by dragging', (tester) async {
    final session = TabSession(Preferences.memory())
      ..select(a)
      ..select(b)
      ..select(c);

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SizedBox(
            height: 42,
            child: RepositoryTabs(
              paths: session.paths,
              active: session.active,
              onSelect: session.select,
              onClose: session.close,
              onMove: session.move,
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('project B'), buttons: kSecondaryMouseButton);
    await tester.pumpAndSettle();
    expect(find.text('Move tab to start'), findsOneWidget);
    expect(find.text('Copy repository path'), findsOneWidget);
    await tester.sendKeyEvent(LogicalKeyboardKey.escape);
    await tester.pumpAndSettle();

    final gesture = await tester.startGesture(
      tester.getCenter(find.text('project A')),
    );
    await gesture.moveBy(const Offset(35, 0));
    await tester.pump();
    await gesture.moveBy(const Offset(235, 0));
    await tester.pumpAndSettle();
    await gesture.up();
    await tester.pumpAndSettle();
    expect(session.paths.first, b);
    expect(session.active, c);
  });
}
