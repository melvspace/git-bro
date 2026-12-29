import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

void main() {
  testWidgets(
    'filter hint, input, cursor and icon share a centerline at all scales',
    (tester) async {
      for (final scale in [0.7, 1.0, 1.25, 1.8]) {
        await tester.pumpWidget(
          MaterialApp(
            theme: graphiteTheme(),
            builder: (_, child) => ScaleViewport(
              factor: scale,
              onStep: (_) {},
              onReset: () {},
              child: child!,
            ),
            home: Scaffold(
              body: SizedBox(
                width: 226,
                child: SearchField(
                  hint: 'Filter refs',
                  icon: LucideIcons.listFilter,
                  onChanged: (_) {},
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        final icon = tester.getCenter(find.byIcon(LucideIcons.listFilter));
        final hint = tester.getCenter(find.text('Filter refs'));
        expect(hint.dy, closeTo(icon.dy, 1.5 * scale));
        await tester.tapAt(icon);
        await tester.pumpAndSettle();
        final field = tester.widget<TextField>(find.byType(TextField));
        expect(field.focusNode!.hasFocus, isTrue);
        expect(field.decoration, isNull);
        await tester.enterText(find.byType(TextField), 'feature/foo');
        await tester.pump();
        final input = tester
            .state<EditableTextState>(find.byType(EditableText))
            .renderEditable;
        final caret = input.getLocalRectForCaret(const TextPosition(offset: 5));
        expect(
          input.localToGlobal(caret.center).dy,
          closeTo(icon.dy, 2 * scale),
        );
        await tester.tap(find.byTooltip('Clear search'));
        await tester.pumpAndSettle();
        expect(find.text('Filter refs'), findsOneWidget);
        await tester.pumpWidget(const SizedBox());
      }
    },
  );
}
