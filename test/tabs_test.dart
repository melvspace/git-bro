import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/changes.dart';
import 'package:git_bro/history.dart';
import 'package:git_bro/main.dart';
import 'package:git_bro/preferences.dart';
import 'package:git_bro/repository.dart';
import 'package:git_bro/tabs.dart';
import 'package:git_bro/worktree.dart';
import 'package:headless/ui_kit.dart';
import 'package:path/path.dart' as p;

import 'git_fixture.dart';

void main() {
  final a = p.join(Directory.systemTemp.path, 'project A');
  final b = p.join(Directory.systemTemp.path, 'project B');
  final c = p.join(Directory.systemTemp.path, 'project C');

  testWidgets('toolbar and tab hover fills reach every edge', (tester) async {
    final boundary = GlobalKey();
    final session = TabSession(Preferences.memory())
      ..select(a)
      ..select(b);

    await tester.pumpWidget(
      MaterialApp(
        theme: graphiteTheme(),
        home: Scaffold(
          body: RepaintBoundary(
            key: boundary,
            child: DesktopToolbar(
              children: [
                action(
                  'Fetch',
                  Icons.download,
                  () {},
                ),
                Expanded(
                  child: RepositoryTabs(
                    session: session,
                    onSelect: session.select,
                    onClose: session.close,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );

    final mouse = await tester.createGesture(kind: PointerDeviceKind.mouse);
    await mouse.addPointer(location: const Offset(600, 150));
    await tester.pumpAndSettle();
    addTearDown(mouse.removePointer);
    final bar = tester.renderObject<RenderRepaintBoundary>(
      find.byKey(boundary),
    );

    Future<int> fill(Rect box) async {
      final image = (await tester.runAsync(bar.toImage))!;
      final bytes = await tester.runAsync(
        () => image.toByteData(format: ui.ImageByteFormat.rawRgba),
      );

      int pixel(int x, int y) => bytes!.getUint32(4 * (image.width * y + x));

      final left = box.left.ceil() + 1;
      final right = box.right.floor() - 3;
      final bottom = image.height - 2;
      final color = pixel(left, 1);
      expect(pixel(left, bottom), color);
      expect(pixel(right, 1), color);
      expect(pixel(right, bottom), color);
      image.dispose();

      return color;
    }

    for (final finder in [find.byType(TextButton), find.byKey(ValueKey(a))]) {
      final rect = tester.getRect(finder);
      final normal = await fill(rect);
      await mouse.moveTo(rect.centerLeft + const Offset(8, 0));
      await tester.pumpAndSettle();
      expect(await fill(rect), isNot(normal));
    }

    await tester.tap(find.byTooltip('Close tab').first);
    expect(session.paths, [b]);
    expect(session.active, b);
  });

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

  test('worktrees stay beside their main tab across moves and restarts', () {
    final other = p.join(Directory.systemTemp.path, 'other');
    final prefs = Preferences.memory({
      'session': [c, b, other, a, c],
    });
    final session = TabSession(prefs);
    final trees = [
      Worktree(path: a, head: 'a', ref: 'refs/heads/main'),
      Worktree(path: b, head: 'b', ref: 'refs/heads/topic'),
      Worktree(path: c, head: '1234567890'),
    ];

    expect(session.updateWorktrees(trees), isTrue);
    expect(session.updateWorktrees(trees), isFalse);
    expect(session.paths, [a, b, c, other]);
    expect(session.adjacent(-1), b);

    session
      ..move(2, 1)
      ..move(1, 3)
      ..toggleGroup(a);
    final restored = TabSession(prefs);
    expect(restored.paths, [other, a, c, b]);
    expect(restored.collapsedTab(a), c);
    expect(restored.active, c);
    expect(restored.rootOf(c), a);

    restored.select(other);
    expect(TabSession(prefs).collapsedTab(a), c);
    restored.select(c);
    restored.close(a);
    expect(restored.paths, [other, c, b]);
    expect(restored.active, c);
    restored.close(c);
    expect(restored.active, b);
    restored.select(a);
    expect(restored.paths, [other, a, b]);

    restored.updateWorktrees([trees.first]);
    expect(TabSession(prefs).rootOf(b), b);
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

      final name = p.basename(repo.root);
      await tester.tap(find.byTooltip('Collapse $name group'));
      await tester.pumpAndSettle();
      expect(find.byTooltip('Close tab'), findsOneWidget);
      expect(TabSession(prefs).collapsedTab(repo.root), repo.root);
      expect(reads, [repo.root]);

      await tester.sendKeyDownEvent(LogicalKeyboardKey.controlLeft);
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.controlLeft);
      await tester.pumpAndSettle();
      expect(TabSession(prefs).active, linked.path);
      expect(find.byTooltip('Close tab'), findsOneWidget);
      expect(
        find.descendant(of: tabs, matching: find.text('feature/docs')),
        findsOneWidget,
      );
      expect(reads, [repo.root, linked.path]);

      await tester.tap(find.byTooltip('Expand $name group'));
      await tester.pumpAndSettle();
      expect(find.byTooltip('Close tab'), findsNWidgets(2));
      await tester.tap(find.byTooltip('Close tab').first);
      await tester.pumpAndSettle();
      expect(TabSession(prefs).paths, [linked.path]);
      expect(TabSession(prefs).active, linked.path);
      expect(find.byTooltip('Collapse $name group'), findsNothing);
      expect(tester.takeException(), isNull);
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
              session: session,
              onSelect: session.select,
              onClose: session.close,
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
