import 'dart:isolate';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'files.dart';
import 'repository.dart';
import 'revision_drag.dart';
import 'revisions.dart';

List<String> showArgs(String id) => [
  'show',
  '--format=',
  '--no-ext-diff',
  '--no-textconv',
  '--no-renames',
  '--diff-merges=first-parent',
  id,
];

typedef Details = ({String message, List<FileStat> files});

Future<Details> loadDetails(String path, String id) => Isolate.run(() async {
  final git = Git(path);
  final result = await Future.wait([
    git.run(['show', '-s', '--format=%B', '--no-show-signature', id]),
    git.run([...showArgs(id), '--numstat', '-z', '--']),
  ]);

  return (message: result.first.trim(), files: parseStats(result.last));
});

final detailsProvider = FutureProvider.autoDispose
    .family<Details, (String, String)>(
      (ref, key) => loadDetails(key.$1, key.$2),
      retry: (_, _) => null,
    );

class CommitDetails extends ConsumerStatefulWidget {
  const CommitDetails({
    super.key,
    required this.commit,
    required this.git,
    required this.focus,
    required this.onClose,
    required this.view,
  });

  final Commit commit;
  final Git git;
  final FocusNode focus;
  final VoidCallback onClose;
  final void Function(String, Future<String>) view;

  @override
  ConsumerState<CommitDetails> createState() => _CommitDetailsState();
}

class _CommitDetailsState extends ConsumerState<CommitDetails> {
  String filter = '';

  @override
  Widget build(BuildContext context) {
    final commit = widget.commit;
    final git = widget.git;
    final state = ref.watch(detailsProvider((git.root, commit.id)));
    final all = state.value?.files ?? const <FileStat>[];
    final files = filter.isEmpty
        ? all
        : all
              .where((file) => file.path.toLowerCase().contains(filter))
              .toList();

    return CustomScrollView(
      slivers: [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(14, 8, 8, 10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Icon(
                      LucideIcons.gitCommitHorizontal,
                      size: 17,
                      color: blue,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: SelectableText(
                        commit.id.substring(0, 12),
                        style: mono.copyWith(color: blue),
                      ),
                    ),
                    IconButton(
                      tooltip: 'Copy commit hash',
                      onPressed: () {
                        Clipboard.setData(ClipboardData(text: commit.id));
                        notice(context, 'Copied commit hash');
                      },
                      icon: const Icon(LucideIcons.copy, size: 15),
                    ),
                    IconButton(
                      tooltip: 'Working tree',
                      onPressed: widget.onClose,
                      icon: const Icon(LucideIcons.x, size: 17),
                    ),
                  ],
                ),
                if (state.hasValue) ...[
                  const SizedBox(height: 8),
                  SelectableText(
                    state.requireValue.message,
                    style: const TextStyle(
                      fontWeight: FontWeight.w500,
                      height: 1.4,
                    ),
                  ),
                  const SizedBox(height: 12),
                ],
                Text(
                  '${commit.author}  ·  ${commit.date}',
                  style: const TextStyle(fontSize: 12, color: muted),
                ),
              ],
            ),
          ),
        ),
        if (state.hasError)
          SliverToBoxAdapter(child: SelectableText('${state.error}'))
        else if (state.isLoading)
          const SliverToBoxAdapter(child: LinearProgressIndicator())
        else ...[
          SliverToBoxAdapter(child: label('Changed files  ${files.length}')),
          if (all.isNotEmpty)
            PinnedHeaderSliver(
              child: FileFilter(
                focus: widget.focus,
                onChanged: (value) => setState(() => filter = value),
              ),
            ),
          if (files.isEmpty)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Text(
                  all.isEmpty ? 'No file changes' : 'No matching files',
                ),
              ),
            ),
          SliverFixedExtentList.builder(
            itemExtent: 34,
            itemCount: files.length,
            itemBuilder: (_, index) {
              final file = files[index];

              return Material(
                color: panel,
                child: InkWell(
                  onTap: () => widget.view(
                    file.path,
                    git.run([
                      ...showArgs(commit.id),
                      '--',
                      file.path,
                    ], preview: true),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    child: Row(
                      children: [
                        const Icon(
                          Icons.description_outlined,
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
            },
          ),
        ],
      ],
    );
  }
}
