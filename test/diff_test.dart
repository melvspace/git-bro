import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/diff.dart';
import 'package:git_bro/preferences.dart';

void main() {
  testWidgets(
    'keeps hunk selection in sync across layouts and returns exact patch lines',
    (tester) async {
      const diff =
          'diff --git a/file b/file\n--- a/file\n+++ b/file\n'
          '@@ -4,3 +4,4 @@\n a\n-b\n+c\n+d\n e\n';
      final preferences = Preferences.memory();
      Set<int>? result;

      await tester.pumpWidget(
        ProviderScope(
          overrides: [preferencesProvider.overrideWithValue(preferences)],
          child: MaterialApp(
            home: Scaffold(
              body: Builder(
                builder: (context) => TextButton(
                  onPressed: () async {
                    result = await showDialog<Set<int>>(
                      context: context,
                      builder: (_) => const DiffView(
                        path: 'file',
                        diff: diff,
                        change: (path: 'file', status: 'M', staged: true),
                      ),
                    );
                  },
                  child: const Text('Open'),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Open'));
      await tester.pumpAndSettle();
      expect(find.text('Unstage file'), findsOneWidget);
      await tester.tap(find.text('Select hunk'));
      await tester.pumpAndSettle();
      expect(find.text('Unstage 3 lines'), findsOneWidget);
      await tester.tap(find.text('Side by side'));
      await tester.pumpAndSettle();
      expect(preferences.integer('splitDiff'), 1);
      expect(find.text('Clear hunk'), findsOneWidget);
      await tester.tap(find.text('+d'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Unstage 2 lines'));
      await tester.pumpAndSettle();
      expect(result, {5, 6});

      await tester.tap(find.text('Open'));
      await tester.pumpAndSettle();
      expect(find.text('Unified'), findsOneWidget);
    },
  );
}
