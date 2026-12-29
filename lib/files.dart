import 'package:flutter/material.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:path/path.dart' as p;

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
