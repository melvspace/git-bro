import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/conflict.dart';
import 'package:git_bro/conflict_view.dart';

void main() {
  testWidgets(
    'resolves two conflicts, previews the result and revises a choice',
    (tester) async {
      final document = ConflictDocument(
        'first\n<<<<<<< HEAD\na\n=======\nb\n>>>>>>> topic\n'
        'middle\n<<<<<<< HEAD\nc\n=======\nd\n>>>>>>> topic\n',
      );
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: ConflictView(path: 'demo', document: document),
          ),
        ),
      );

      expect(
        tester.widget<FilledButton>(find.byType(FilledButton)).onPressed,
        isNull,
      );
      await tester.tap(find.text('Keep incoming'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Keep both'));
      await tester.pumpAndSettle();
      expect(find.text('first\nb\nmiddle\nc\nd\n'), findsOneWidget);
      await tester.tap(find.text('Edit choices'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Keep current'));
      await tester.pumpAndSettle();
      expect(find.text('first\nb\nmiddle\nc\n'), findsOneWidget);
      expect(
        tester.widget<FilledButton>(find.byType(FilledButton)).onPressed,
        isNotNull,
      );
    },
  );
}
