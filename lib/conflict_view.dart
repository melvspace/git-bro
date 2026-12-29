import 'package:flutter/material.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'conflict.dart';

class ConflictView extends StatefulWidget {
  const ConflictView({super.key, required this.path, required this.document});

  final String path;
  final ConflictDocument document;

  @override
  State<ConflictView> createState() => _ConflictViewState();
}

class _ConflictViewState extends State<ConflictView> {
  late final blocks = widget.document.blocks;
  late final choices = List<Resolution?>.filled(blocks.length, null);
  int index = 0;
  bool preview = false;

  void choose(Resolution choice) {
    setState(() {
      choices[index] = choice;
      final next = choices.indexOf(null);

      if (next < 0) {
        preview = true;
      } else {
        index = next;
      }
    });
  }

  Widget code(String value) => ColoredBox(
    color: base,
    child: SizedBox.expand(
      child: SingleChildScrollView(
        key: ValueKey((index, preview)),
        padding: const EdgeInsets.all(14),
        child: SelectableText(value.isEmpty ? '(empty)' : value, style: mono),
      ),
    ),
  );

  Widget side(Resolution choice) {
    final current = choice == Resolution.current;
    final block = blocks[index];
    final active =
        choices[index] == choice || choices[index] == Resolution.both;

    return Expanded(
      child: Column(
        children: [
          Container(
            color: raised,
            padding: const EdgeInsets.only(left: 14),
            child: DesktopToolbar(
              height: 36,
              children: [
                Expanded(
                  child: Text(
                    current ? block.left : block.right,
                    style: TextStyle(color: current ? blue : green),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                action(
                  current ? 'Keep current' : 'Keep incoming',
                  active ? LucideIcons.circleCheck : LucideIcons.circle,
                  () => choose(choice),
                ),
              ],
            ),
          ),
          Expanded(child: code(current ? block.current : block.incoming)),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final ready = !choices.contains(null);
    final wide = MediaQuery.sizeOf(context).width > 760;

    return Dialog(
      insetPadding: const EdgeInsets.all(18),
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.only(left: 14),
            child: DesktopToolbar(
              height: 36,
              children: [
                Expanded(
                  child: Text(
                    widget.path,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                if (ready)
                  action(
                    preview ? 'Edit choices' : 'Preview',
                    preview ? LucideIcons.pencil : LucideIcons.eye,
                    () => setState(() => preview = !preview),
                  ),
                IconButton(
                  tooltip: 'Cancel',
                  onPressed: () => Navigator.pop(context),
                  icon: const Icon(LucideIcons.x, size: 18),
                ),
              ],
            ),
          ),
          divider,
          if (preview)
            Expanded(
              child: code(widget.document.result(choices.cast<Resolution>())),
            )
          else ...[
            DesktopToolbar(
              height: 36,
              children: [
                IconButton(
                  tooltip: 'Previous conflict',
                  onPressed: index > 0 ? () => setState(() => index--) : null,
                  icon: const Icon(LucideIcons.chevronLeft, size: 16),
                ),
                Expanded(
                  child: Text(
                    'Conflict ${index + 1} of ${blocks.length}  ·  Line ${blocks[index].line}',
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                IconButton(
                  tooltip: 'Next conflict',
                  onPressed: index + 1 < blocks.length
                      ? () => setState(() => index++)
                      : null,
                  icon: const Icon(LucideIcons.chevronRight, size: 16),
                ),
                action(
                  'Keep both',
                  LucideIcons.combine,
                  () => choose(Resolution.both),
                ),
              ],
            ),
            Expanded(
              child: Flex(
                direction: wide ? Axis.horizontal : Axis.vertical,
                children: [
                  side(Resolution.current),
                  wide ? vertical : divider,
                  side(Resolution.incoming),
                ],
              ),
            ),
          ],
          divider,
          Padding(
            padding: const EdgeInsets.all(10),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    preview
                        ? 'Result preview'
                        : '${choices.whereType<Resolution>().length} of ${blocks.length} resolved',
                    style: const TextStyle(color: muted),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                FilledButton(
                  onPressed: !ready
                      ? null
                      : () =>
                            Navigator.pop(context, choices.cast<Resolution>()),
                  child: const Text('Save and stage'),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
