import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:git_bro/changes.dart';
import 'package:git_bro/repository.dart';
import 'package:headless/ui_kit.dart';

Widget panes(String status, ValueChanged<List<Change>> move) => MaterialApp(
  home: Scaffold(
    body: SizedBox(
      width: 340,
      child: ChangePanes(
        tree: WorkingTree.parse(status),
        onView: (_) {},
        onMove: move,
      ),
    ),
  ),
);

void main() {
  testWidgets('renders large split lists lazily and resizes independently', (
    tester,
  ) async {
    final status = List.generate(50000, (i) => 'AD dir/file$i\x00').join();
    await tester.pumpWidget(panes(status, (_) {}));

    expect(find.text('50000'), findsNWidgets(2));
    expect(find.text('file0'), findsNWidgets(2));
    expect(find.byType(Draggable<FileDrag>).evaluate().length, lessThan(60));

    final staged = find.text('Staged');
    final before = tester.getCenter(staged);
    await tester.drag(find.byType(SplitHandle), const Offset(0, -75));
    await tester.pumpAndSettle();
    expect(tester.getCenter(staged).dy, lessThan(before.dy - 30));

    await tester.sendEventToBinding(
      PointerScrollEvent(
        position: tester.getCenter(find.byType(ListView).first),
        scrollDelta: const Offset(0, 200),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('file0').hitTestable(), findsOneWidget);
  });

  testWidgets('drags selected paths into an empty staged pane', (tester) async {
    final moves = <List<Change>>[];
    await tester.pumpWidget(panes(' M a\x00 M b\x00 M c\x00', moves.add));

    await tester.sendKeyDownEvent(LogicalKeyboardKey.controlLeft);
    await tester.tap(find.text('a'));
    await tester.tap(find.text('c'));
    await tester.sendKeyUpEvent(LogicalKeyboardKey.controlLeft);
    await tester.pump();
    expect(find.text('Stage 2'), findsOneWidget);
    final from = tester.getCenter(find.text('a'));
    final to = tester.getCenter(find.text('Drop files here to stage'));

    await tester.dragFrom(from, to - from);
    await tester.pumpAndSettle();
    expect(moves.single.map((c) => c.path), ['a', 'c']);
  });

  testWidgets('unstage drag leaves unrelated files alone', (tester) async {
    final moves = <List<Change>>[];
    await tester.pumpWidget(panes('M  staged\x00 M unstaged\x00', moves.add));
    final from = tester.getCenter(find.text('staged'));
    final to = tester.getCenter(find.text('unstaged'));

    await tester.dragFrom(from, to - from);
    await tester.pumpAndSettle();
    expect(moves.single.single.staged, isTrue);
    expect(moves.single.single.path, 'staged');
  });

  testWidgets('filtering changes limits bulk stage to matching paths', (
    tester,
  ) async {
    final moves = <List<Change>>[];
    await tester.pumpWidget(
      panes(' M one/a\x00 M two/a\x00M  two/b\x00', moves.add),
    );
    await tester.enterText(find.byType(TextField), 'TWO/');
    await tester.pumpAndSettle();
    expect(find.text('Stage all'), findsNothing);
    await tester.tap(find.text('Stage 1'));
    expect(moves.single.single.path, 'two/a');
    await tester.tap(find.byTooltip('Clear file filter'));
    await tester.pumpAndSettle();
    expect(find.text('Stage all'), findsOneWidget);
  });

  testWidgets('a file context menu stages only the chosen file', (
    tester,
  ) async {
    final moves = <List<Change>>[];
    await tester.pumpWidget(panes(' M a\x00 M b\x00', moves.add));
    await tester.tap(find.text('b'), buttons: kSecondaryMouseButton);
    await tester.pumpAndSettle();
    expect(find.text('Copy relative path'), findsOneWidget);
    await tester.tap(find.text('Stage file'));
    await tester.pumpAndSettle();
    expect(moves.single.single.path, 'b');
  });
}
