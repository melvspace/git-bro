import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'patch.dart';
import 'preferences.dart';
import 'repository.dart';

class DiffView extends ConsumerStatefulWidget {
  const DiffView({
    super.key,
    required this.path,
    required this.diff,
    this.change,
  });

  final String path, diff;
  final Change? change;

  @override
  ConsumerState<DiffView> createState() => _DiffViewState();
}

class _DiffViewState extends ConsumerState<DiffView> {
  final selected = <int>{};
  late final prefs = ref.read(preferencesProvider);
  late final patch = Patch(widget.diff);
  late bool split = prefs.integer('splitDiff') == 1;
  late final selectable = widget.change?.status == 'M' && patch.selectable;
  late final verb = widget.change?.staged == true ? 'Unstage' : 'Stage';

  void toggleHunk(Hunk hunk) {
    setState(() {
      if (hunk.changes.every(selected.contains)) {
        selected.removeAll(hunk.changes);
      } else {
        selected.addAll(hunk.changes);
      }
    });
  }

  Widget hunkHeader(Hunk hunk) {
    final checked = hunk.changes.every(selected.contains);

    return Container(
      color: raised,
      padding: const EdgeInsets.only(left: 12),
      child: DesktopToolbar(
        height: selectable ? 36 : 24,
        children: [
          Expanded(
            child: Text(
              patch.lines[hunk.header],
              style: mono.copyWith(color: blue),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ),
          if (selectable)
            action(
              checked ? 'Clear hunk' : 'Select hunk',
              checked ? LucideIcons.squareCheck : LucideIcons.square,
              () => toggleHunk(hunk),
            ),
        ],
      ),
    );
  }

  Widget number(int? value) => SelectionContainer.disabled(
    child: SizedBox(
      width: 48,
      child: Text(
        value?.toString() ?? '',
        textAlign: TextAlign.right,
        style: mono.copyWith(color: muted),
      ),
    ),
  );

  Widget line(int? index, {bool? right}) {
    if (index == null) return const SizedBox.shrink();

    final text = patch.lines[index];
    final numbers = patch.numbers[index];
    final change = patch.changed(index);
    final checked = selected.contains(index);
    final color = change ? (text.startsWith('+') ? green : accent) : ink;

    return Material(
      color: checked
          ? color.withValues(alpha: 0.21)
          : change
          ? color.withValues(alpha: 0.08)
          : base,
      child: InkWell(
        onTap: !selectable || !change
            ? null
            : () => setState(() {
                if (!selected.add(index)) selected.remove(index);
              }),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 3, horizontal: 6),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (selectable)
                SizedBox(
                  width: 18,
                  child: change
                      ? Icon(
                          checked
                              ? LucideIcons.squareCheck
                              : LucideIcons.square,
                          size: 15,
                          color: color,
                        )
                      : null,
                ),
              if (right != true) number(numbers.before),
              if (right != false) number(numbers.after),
              const SizedBox(width: 14),
              Expanded(
                child: Text(text, style: mono.copyWith(color: color)),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget content(bool sideBySide) {
    if (patch.lines.isEmpty && !patch.truncated) {
      return const Center(child: Text('No textual changes'));
    }

    return SelectionArea(
      child: ListView.builder(
        key: ValueKey(sideBySide),
        itemCount: sideBySide
            ? patch.split.length
            : patch.lines.length - patch.startIndex,
        itemBuilder: (_, i) {
          final row = sideBySide ? patch.split[i] : null;
          final index = row == null
              ? i + patch.startIndex
              : row.left ?? row.right!;
          final hunk = patch.hunks[index];

          if (hunk != null) return hunkHeader(hunk);

          if (row == null) return line(index);

          return Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(child: line(row.left, right: false)),
              const SizedBox(width: 1),
              Expanded(child: line(row.right, right: true)),
            ],
          );
        },
      ),
    );
  }

  void toggleLayout() {
    setState(() => split = !split);
    prefs.save('splitDiff', split ? 1 : 0);
  }

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    final sideBySide = split && width >= 600;
    final count = selected.length;

    return Dialog(
      insetPadding: EdgeInsets.all(width < 680 ? 8 : 24),
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          DesktopToolbar(
            height: 36,
            children: [
              const SizedBox(width: 16),
              Expanded(
                child: Tooltip(
                  message: widget.path,
                  child: Text(
                    widget.path,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ),
              if (width > 520 && patch.hunks.isNotEmpty) ...[
                Text(
                  ' +${patch.insertions}',
                  style: mono.copyWith(color: green),
                ),
                Text(
                  '  -${patch.deletions} ',
                  style: mono.copyWith(color: accent),
                ),
                const SizedBox(width: 16),
              ],
              if (width >= 600)
                action(
                  sideBySide ? 'Unified' : 'Side by side',
                  sideBySide ? LucideIcons.rows2 : LucideIcons.columns2,
                  toggleLayout,
                ),
              IconButton(
                tooltip: 'Close diff',
                onPressed: () => Navigator.pop(context),
                icon: const Icon(LucideIcons.x, size: 18),
              ),
            ],
          ),
          divider,
          if (patch.truncated)
            const Padding(
              padding: EdgeInsets.all(10),
              child: Text(
                'Preview stopped at a long line or 50,000 lines. Partial staging is disabled.',
              ),
            ),
          Expanded(
            child: ColoredBox(color: base, child: content(sideBySide)),
          ),
          if (widget.change != null && widget.change!.status != 'U') ...[
            divider,
            Padding(
              padding: const EdgeInsets.all(10),
              child: Row(
                children: [
                  if (count > 0)
                    TextButton(
                      onPressed: () => setState(selected.clear),
                      child: const Text('Clear'),
                    ),
                  const Spacer(),
                  FilledButton(
                    onPressed: () => Navigator.pop(context, selected),
                    child: Text(
                      count == 0
                          ? '$verb file'
                          : '$verb $count ${count == 1 ? 'line' : 'lines'}',
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}
