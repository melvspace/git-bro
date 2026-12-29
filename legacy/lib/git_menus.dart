import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'repository.dart';
import 'revision_drag.dart';
import 'revisions.dart';

class GitMenus {
  const GitMenus({
    required this.context,
    required this.repo,
    required this.execute,
    required this.runAction,
    required this.named,
    required this.push,
    required this.history,
    required this.activateBranch,
    required this.view,
  });

  final BuildContext context;
  final Repository repo;
  final void Function(List<String>, {String? confirm}) execute;
  final ValueChanged<RevisionAction> runAction;
  final void Function(String, String) named;
  final ValueChanged<Revision> push;
  final ValueChanged<String> history, activateBranch;
  final void Function(String, Future<String>) view;

  Revision? get current {
    final ref = repo.currentRef;

    return ref != null && repo.refs.containsKey(ref)
        ? Revision.ref(repo, ref)
        : null;
  }

  void copy(String text) {
    Clipboard.setData(ClipboardData(text: text));
    notice(context, 'Copied to clipboard');
  }

  List<MenuAction> integrations(Revision source) {
    final target = current;

    if (target == null || target.id == source.id) return [];

    final options = revisionActions(source, target);
    final rebase = revisionActions(
      target,
      source,
    ).where((action) => action.kind == RevisionOperation.rebase).firstOrNull;
    final actions = [
      for (final option in options)
        if (option.kind != RevisionOperation.rebase &&
            option.kind != RevisionOperation.push)
          option,
      ?rebase,
    ];

    return [
      for (final action in actions)
        MenuAction(
          switch (action.kind) {
            RevisionOperation.merge => 'Merge into current branch…',
            RevisionOperation.squash => 'Squash into current branch…',
            RevisionOperation.rebase => 'Rebase current branch here…',
            RevisionOperation.compare => 'Compare with current branch',
            RevisionOperation.cherryPick => 'Cherry-pick commit…',
            RevisionOperation.push => 'Push branch…',
          },
          operationIcon(action.kind),
          () => runAction(action),
          iconColor: action.kind == RevisionOperation.merge ? green : muted,
          help: action.title,
          dividerBefore: action == actions.first,
        ),
    ];
  }

  void reference(String ref, Offset position) {
    final point = Revision.ref(repo, ref);
    final name = point.label;
    final tracked = point.remote ? repo.trackingBranches(ref) : [ref];
    final owner = tracked.length == 1 ? repo.checkoutFor(tracked.single) : null;

    showActionMenu(
      context: context,
      position: position,
      width: 272,
      header: MenuHeading(
        title: name,
        icon: revisionIcon(point),
        color: revisionColor(point),
      ),
      actions: [
        if (!point.tag && !point.current && owner?.path != repo.root)
          MenuAction(
            owner != null
                ? 'Open worktree'
                : tracked.isEmpty
                ? 'Track remote branch…'
                : tracked.length > 1
                ? 'Choose tracking branch…'
                : 'Switch to branch',
            owner != null ? LucideIcons.folderGit2 : LucideIcons.arrowRightLeft,
            () => activateBranch(ref),
          ),
        if (point.tag)
          MenuAction(
            'Check out detached',
            LucideIcons.gitCommitHorizontal,
            () => execute(['switch', '--detach', ref]),
          ),
        MenuAction(
          'Show history',
          LucideIcons.history,
          () => history(ref),
        ),
        MenuAction(
          'Copy name',
          LucideIcons.copy,
          () => copy(name),
        ),
        ...integrations(point),
        MenuAction(
          'Create branch here…',
          LucideIcons.gitBranchPlus,
          () => named('branch', ref),
          dividerBefore: true,
        ),
        if (point.local) ...[
          if (repo.remotes.isNotEmpty)
            MenuAction(
              'Push branch…',
              LucideIcons.arrowUpFromLine,
              () => push(point),
              iconColor: blue,
            ),
          MenuAction(
            'Rename branch…',
            LucideIcons.pencil,
            () async {
              final next = await prompt(
                context,
                'Rename $name',
                field: 'New name',
              );

              if (next != null && context.mounted) {
                execute(['branch', '-m', '--', name, next]);
              }
            },
          ),
        ],
        if (point.local && !point.current && owner == null)
          MenuAction(
            'Delete merged branch…',
            LucideIcons.trash2,
            () =>
                execute(['branch', '-d', '--', name], confirm: 'Delete $name?'),
            destructive: true,
            dividerBefore: true,
          ),
        if (point.tag)
          MenuAction(
            'Delete local tag…',
            LucideIcons.trash2,
            () => execute([
              'tag',
              '-d',
              '--',
              name,
            ], confirm: 'Delete tag $name?'),
            destructive: true,
            dividerBefore: true,
          ),
      ],
    );
  }

  void commit(Commit commit, Offset position) {
    showActionMenu(
      context: context,
      position: position,
      width: 272,
      header: MenuHeading(
        title: commit.subject,
        icon: LucideIcons.gitCommitHorizontal,
        color: blue,
      ),
      actions: [
        MenuAction(
          'Copy commit hash',
          LucideIcons.copy,
          () => copy(commit.id),
        ),
        MenuAction(
          'Copy commit subject',
          LucideIcons.clipboardCopy,
          () => copy(commit.subject),
        ),
        ...integrations(Revision.commit(repo, commit)),
        MenuAction(
          'Create branch here…',
          LucideIcons.gitBranchPlus,
          () => named('branch', commit.id),
          dividerBefore: true,
        ),
        MenuAction(
          'Tag commit…',
          LucideIcons.tag,
          () => named('tag', commit.id),
        ),
      ],
    );
  }

  void stash(String stash, Offset position) {
    showActionMenu(
      context: context,
      position: position,
      header: MenuHeading(
        title: repo.stashes[stash]!,
        icon: LucideIcons.archive,
      ),
      actions: [
        MenuAction(
          'View changes',
          LucideIcons.fileDiff,
          () => view(
            stash,
            repo.run([
              'stash',
              'show',
              '--no-ext-diff',
              '-p',
              '-u',
              stash,
            ], preview: true),
          ),
        ),
        for (final (command, label, icon) in [
          ('apply', 'Apply', LucideIcons.archiveRestore),
          ('pop', 'Pop', LucideIcons.undo2),
          ('drop', 'Drop', LucideIcons.trash2),
        ])
          MenuAction(
            '$label stash…',
            icon,
            () => execute(['stash', command, stash], confirm: '$label $stash?'),
            destructive: command == 'drop',
            dividerBefore: command == 'drop',
          ),
      ],
    );
  }
}
