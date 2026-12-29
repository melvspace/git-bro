import 'package:flutter/material.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:path/path.dart' as p;

class FileFilter extends StatefulWidget {
  const FileFilter({super.key, required this.onChanged, this.focus});

  final ValueChanged<String> onChanged;
  final FocusNode? focus;

  @override
  State<FileFilter> createState() => _FileFilterState();
}

class _FileFilterState extends State<FileFilter> {
  final query = TextEditingController();

  @override
  void dispose() {
    query.dispose();
    super.dispose();
  }

  void update() {
    setState(() {});
    widget.onChanged(query.text.trim().toLowerCase());
  }

  @override
  Widget build(BuildContext context) => TextField(
    controller: query,
    focusNode: widget.focus,
    style: const TextStyle(fontSize: 13),
    decoration: InputDecoration(
      hintText: 'Filter files by path',
      border: InputBorder.none,
      prefixIcon: const Icon(LucideIcons.listFilter, size: 15),
      suffixIcon: query.text.isEmpty
          ? null
          : IconButton(
              tooltip: 'Clear file filter',
              onPressed: () {
                query.clear();
                update();
              },
              icon: const Icon(Icons.close, size: 15),
            ),
    ),
    onChanged: (_) => update(),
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
                style: const TextStyle(fontSize: 11, color: muted),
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
