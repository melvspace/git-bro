import 'dart:io';

import 'package:desktop_drop/desktop_drop.dart';
import 'package:flutter/material.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:path/path.dart' as p;

Future<Set<String>> droppedDirectories(Iterable<String> paths) async {
  final directories = <String>{};

  for (final path in paths) {
    if (!p.isAbsolute(path)) continue;

    final type = await FileSystemEntity.type(path);

    if (type == FileSystemEntityType.directory && p.basename(path) != '.git') {
      directories.add(path);
    } else if (type == FileSystemEntityType.file ||
        type == FileSystemEntityType.directory) {
      directories.add(p.dirname(path));
    }
  }

  return directories;
}

class RepositoryDrop extends StatefulWidget {
  const RepositoryDrop({super.key, required this.open, required this.child});

  final Future<void> Function(String) open;
  final Widget child;

  @override
  State<RepositoryDrop> createState() => _RepositoryDropState();
}

class _RepositoryDropState extends State<RepositoryDrop> {
  bool hovering = false;

  Future<void> onDrop(DropDoneDetails details) async {
    if (ModalRoute.isCurrentOf(context) != true) return;

    try {
      final paths = await droppedDirectories(
        details.files.map((file) => file.path),
      );

      if (!mounted) return;

      if (paths.isEmpty) {
        notice(context, 'Drop a local repository folder or a file inside one.');

        return;
      }

      for (final path in paths) {
        if (!mounted) return;

        await widget.open(path);
      }
    } catch (error) {
      if (mounted) notice(context, error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);

    // DesktopDrop converts native screen coordinates before Flutter applies
    // the workspace transform. Give it the display's physical pixel ratio.
    return MediaQuery(
      data: media.copyWith(devicePixelRatio: View.of(context).devicePixelRatio),
      child: DropTarget(
        onDragEntered: (_) {
          if (ModalRoute.isCurrentOf(context) == true) {
            setState(() => hovering = true);
          }
        },
        onDragExited: (_) => setState(() => hovering = false),
        onDragDone: onDrop,
        child: MediaQuery(
          data: media,
          child: Stack(
            fit: StackFit.expand,
            children: [
              widget.child,
              if (hovering)
                IgnorePointer(
                  child: Container(
                    decoration: BoxDecoration(
                      color: base.withValues(alpha: 0.88),
                      border: Border.all(color: accent, width: 3),
                    ),
                    child: const Center(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            LucideIcons.folderGit2,
                            color: accent,
                            size: 40,
                          ),
                          SizedBox(height: 12),
                          Text(
                            'Drop to open repository',
                            style: TextStyle(fontSize: 20),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
