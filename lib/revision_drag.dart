import 'package:flutter/material.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'revisions.dart';

typedef RevisionDrop = void Function(
  Revision source,
  Revision target,
  Offset position,
);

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
    onAcceptWithDetails: (event) => onDrop(event.data, revision, event.offset),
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

IconData operationIcon(RevisionOperation kind) => switch (kind) {
  RevisionOperation.merge => LucideIcons.gitMerge,
  RevisionOperation.squash => LucideIcons.combine,
  RevisionOperation.rebase => LucideIcons.gitPullRequestArrow,
  RevisionOperation.cherryPick => LucideIcons.cherry,
  RevisionOperation.push => LucideIcons.arrowUpFromLine,
  RevisionOperation.compare => LucideIcons.gitCompareArrows,
};

IconData revisionIcon(Revision point) {
  if (point.ref == null) return LucideIcons.gitCommitHorizontal;
  if (point.remote) return LucideIcons.cloud;
  if (point.tag) return LucideIcons.tag;

  return LucideIcons.gitBranch;
}

Color revisionColor(Revision point) => point.current
    ? green
    : point.remote
    ? blue
    : point.tag
    ? muted
    : silver;

String dropLabel(RevisionAction action) => switch (action.kind) {
  RevisionOperation.merge => 'Merge into target…',
  RevisionOperation.squash => 'Squash and stage…',
  RevisionOperation.rebase =>
    action.source.local
        ? 'Rebase source onto target…'
        : 'Rebase target onto source…',
  RevisionOperation.cherryPick => 'Cherry-pick onto target…',
  RevisionOperation.push => 'Push to remote branch…',
  RevisionOperation.compare => 'Compare changes',
};

Future<RevisionAction?> chooseRevisionAction(
  BuildContext context,
  List<RevisionAction> actions,
  Offset position,
) {
  final source = actions.first.source;
  final target = actions.first.target;

  return showDesktopMenu<RevisionAction>(
    context: context,
    position: position,
    width: 316,
    header: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        MenuHeading(
          caption: 'Source',
          title: source.label,
          icon: revisionIcon(source),
          color: revisionColor(source),
        ),
        MenuHeading(
          caption: 'Target',
          title: target.label,
          icon: revisionIcon(target),
          color: revisionColor(target),
        ),
      ],
    ),
    commands: [
      for (final action in actions)
        MenuCommand(
          label: dropLabel(action),
          icon: operationIcon(action.kind),
          iconColor: switch (action.kind) {
            RevisionOperation.merge => green,
            RevisionOperation.push => blue,
            _ => muted,
          },
          value: action,
          help: [
            action.title,
            if (action.switches) 'Switch to ${action.checkout} first.',
            action.description,
          ].join('\n'),
          dividerBefore:
              action.kind == RevisionOperation.compare && actions.length > 1,
        ),
    ],
  );
}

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
              icon: const Icon(LucideIcons.x),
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
