import 'dart:async';

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'revisions.dart';
import 'style.dart';

typedef RevisionDrop = void Function(Revision source, Revision target);

class RevisionHandle extends StatelessWidget {
  const RevisionHandle({
    super.key,
    required this.revision,
    required this.onDrop,
    required this.child,
  });

  final Revision revision;
  final RevisionDrop onDrop;
  final Widget child;

  @override
  Widget build(BuildContext context) => DragTarget<Revision>(
    onWillAcceptWithDetails: (event) => revision.accepts(event.data),
    onAcceptWithDetails: (event) => onDrop(event.data, revision),
    builder: (_, candidates, _) {
      final hover = candidates.isNotEmpty;

      return DecoratedBox(
        position: DecorationPosition.foreground,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(4),
          border: hover ? Border.all(color: accent, width: 1.5) : null,
          color: hover ? accent.withValues(alpha: 0.1) : null,
        ),
        child: Draggable<Revision>(
          data: revision,
          maxSimultaneousDrags: 1,
          dragAnchorStrategy: pointerDragAnchorStrategy,
          feedback: Transform.translate(
            offset: const Offset(12, 12),
            child: DragLabel(
              text: revision.label,
              icon: revision.ref == null
                  ? LucideIcons.gitCommitHorizontal
                  : LucideIcons.gitBranch,
            ),
          ),
          childWhenDragging: Opacity(opacity: 0.4, child: child),
          child: child,
        ),
      );
    },
  );
}

class ExpandOnHover extends StatefulWidget {
  const ExpandOnHover({super.key, required this.onExpand, required this.child});

  final VoidCallback onExpand;
  final Widget child;

  @override
  State<ExpandOnHover> createState() => _ExpandOnHoverState();
}

class _ExpandOnHoverState extends State<ExpandOnHover> {
  Timer? timer;

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => DragTarget<Revision>(
    onWillAcceptWithDetails: (_) {
      timer?.cancel();
      timer = Timer(const Duration(milliseconds: 450), widget.onExpand);

      return false;
    },
    onLeave: (_) => timer?.cancel(),
    builder: (_, _, _) => widget.child,
  );
}

IconData operationIcon(RevisionOperation kind) => switch (kind) {
  RevisionOperation.merge => LucideIcons.gitMerge,
  RevisionOperation.squash => LucideIcons.combine,
  RevisionOperation.rebase => LucideIcons.gitPullRequestArrow,
  RevisionOperation.cherryPick => LucideIcons.cherry,
  RevisionOperation.push => LucideIcons.arrowUpFromLine,
  RevisionOperation.compare => LucideIcons.gitCompareArrows,
};

Future<RevisionAction?> chooseRevisionAction(
  BuildContext context,
  List<RevisionAction> actions,
) => showDialog<RevisionAction>(
  context: context,
  builder: (context) => AlertDialog(
    title: const Text('Choose an action'),
    contentPadding: const EdgeInsets.only(top: 14),
    content: SizedBox(
      width: 490,
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final action in actions)
              ListTile(
                minVerticalPadding: 12,
                contentPadding: const EdgeInsets.symmetric(horizontal: 24),
                leading: Icon(
                  operationIcon(action.kind),
                  size: 19,
                  color: accent,
                ),
                title: Text(
                  action.title,
                  style: const TextStyle(
                    fontWeight: FontWeight.w600,
                    fontSize: 14,
                  ),
                ),
                subtitle: Text(
                  [
                    if (action.switches) 'Switch to ${action.checkout} first.',
                    action.description,
                  ].join(' '),
                  style: const TextStyle(fontSize: 12, color: muted),
                ),
                onTap: () => Navigator.pop(context, action),
              ),
          ],
        ),
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cancel'),
      ),
    ],
  ),
);

class Comparison extends StatefulWidget {
  const Comparison({super.key, required this.action, required this.onView});

  final RevisionAction action;
  final void Function(String, Future<String>) onView;

  @override
  State<Comparison> createState() => _ComparisonState();
}

class _ComparisonState extends State<Comparison> {
  late final action = widget.action;
  late final repo = action.source.repo;
  late final args = [
    'diff',
    '--no-ext-diff',
    '--no-textconv',
    '--no-renames',
    action.target.id,
    action.source.id,
  ];
  late final files = repo
      .run([...args, '--numstat', '-z', '--'])
      .then(parseStats);

  @override
  Widget build(BuildContext context) => Dialog(
    child: SizedBox(
      width: 720,
      height: 560,
      child: Column(
        children: [
          ListTile(
            leading: const Icon(LucideIcons.gitCompareArrows, size: 18),
            title: Text('${action.target.label}  →  ${action.source.label}'),
            subtitle: Text(
              '${action.target.id.substring(0, 8)}  →  ${action.source.id.substring(0, 8)}',
              style: mono,
            ),
            trailing: IconButton(
              tooltip: 'Close comparison',
              onPressed: () => Navigator.pop(context),
              icon: const Icon(Icons.close),
            ),
          ),
          divider,
          Expanded(
            child: FutureBuilder(
              future: files,
              builder: (_, snapshot) {
                if (snapshot.hasError) {
                  return Center(child: Text('${snapshot.error}'));
                }

                if (!snapshot.hasData) {
                  return const Center(child: CircularProgressIndicator());
                }

                final stats = snapshot.requireData;

                if (stats.isEmpty) {
                  return const Center(child: Text('No file differences'));
                }

                return ListView.builder(
                  itemExtent: 34,
                  itemCount: stats.length,
                  itemBuilder: (_, i) {
                    final file = stats[i];

                    return item(
                      title: file.path,
                      icon: LucideIcons.fileDiff,
                      trailing: FileCounts(file: file),
                      onTap: () => widget.onView(
                        file.path,
                        repo.run([...args, '--', file.path], preview: true),
                      ),
                    );
                  },
                );
              },
            ),
          ),
        ],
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
