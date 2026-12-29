import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:path/path.dart' as p;

import 'revisions.dart';

class FileFilter extends StatelessWidget {
  const FileFilter({super.key, required this.onChanged, this.focus});

  final ValueChanged<String> onChanged;
  final FocusNode? focus;

  @override
  Widget build(BuildContext context) => SearchField(
    focusNode: focus,
    hint: 'Filter files by path',
    icon: LucideIcons.listFilter,
    clearLabel: 'Clear file filter',
    onChanged: (value) => onChanged(value.trim().toLowerCase()),
  );
}

class FileLabel extends StatelessWidget {
  const FileLabel(this.path, {super.key});

  final String path;

  @override
  Widget build(BuildContext context) {
    final directory = p.posix.dirname(path);

    return Tooltip(
      message: path,
      child: Row(
        children: [
          Flexible(
            flex: 2,
            child: Text(
              p.posix.basename(path),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ),
          if (directory != '.') ...[
            const SizedBox(width: 8),
            Flexible(
              child: Text(
                directory,
                style: captionStyle.copyWith(fontSize: 11),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

Future<void> fileMenu({
  required BuildContext context,
  required Offset position,
  required String path,
  required VoidCallback onView,
  String viewLabel = 'View changes',
  MenuAction? move,
}) => showActionMenu(
  context: context,
  position: position,
  header: MenuHeading(
    title: p.posix.basename(path),
    icon: LucideIcons.fileText,
  ),
  actions: [
    MenuAction(
      viewLabel,
      LucideIcons.fileDiff,
      onView,
    ),
    ?move,
    MenuAction(
      'Copy relative path',
      LucideIcons.copy,
      () => Clipboard.setData(ClipboardData(text: path)),
      dividerBefore: true,
    ),
    MenuAction(
      'Copy file name',
      LucideIcons.clipboardCopy,
      () => Clipboard.setData(ClipboardData(text: p.posix.basename(path))),
    ),
  ],
);

class FileStatRow extends StatelessWidget {
  const FileStatRow({super.key, required this.file, required this.onView});

  final FileStat file;
  final VoidCallback onView;

  @override
  Widget build(BuildContext context) => Material(
    color: panel,
    child: InkWell(
      onTap: onView,
      onSecondaryTapUp: (event) => fileMenu(
        context: context,
        position: event.globalPosition,
        path: file.path,
        onView: onView,
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12),
        child: Row(
          children: [
            const Icon(
              LucideIcons.fileText,
              size: 16,
              color: muted,
            ),
            const SizedBox(width: 8),
            Expanded(child: FileLabel(file.path)),
            FileCounts(file: file),
          ],
        ),
      ),
    ),
  );
}

class FileCounts extends StatelessWidget {
  const FileCounts({super.key, required this.file});

  final FileStat file;

  @override
  Widget build(BuildContext context) {
    if (file.added == null) return const Text('Binary', style: mono);

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(' +${file.added}', style: mono.copyWith(color: green)),
        Text('  -${file.removed}', style: mono.copyWith(color: accent)),
      ],
    );
  }
}
