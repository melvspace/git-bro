import 'package:flutter/material.dart';
import 'package:headless/ui_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'revisions.dart';

class PushDialog extends StatefulWidget {
  const PushDialog({super.key, required this.source, this.remote});

  final Revision source;
  final String? remote;

  @override
  State<PushDialog> createState() => _PushDialogState();
}

class _PushDialogState extends State<PushDialog> {
  late final repo = widget.source.repo;
  late final upstream = repo.tracking[widget.source.ref];
  late String remote =
      widget.remote ??
      (repo.remotes.contains(upstream?.remote)
          ? upstream!.remote
          : repo.remotes.contains('origin')
          ? 'origin'
          : repo.remotes.first);
  late final branch = TextEditingController(
    text: remote == upstream?.remote ? upstream!.branch : widget.source.label,
  );
  late bool track = upstream == null;

  @override
  void dispose() {
    branch.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final target = branch.text.trim();
    final known = repo.refs.containsKey('refs/remotes/$remote/$target');
    final unchanged = upstream?.remote == remote && upstream?.branch == target;

    return AlertDialog(
      title: const Text('Push branch'),
      content: SizedBox(
        width: 420,
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  const Icon(
                    LucideIcons.gitBranch,
                    color: green,
                    size: 15,
                  ),
                  const SizedBox(width: 8),
                  Expanded(child: Text(widget.source.label)),
                  Text(widget.source.id.substring(0, 8), style: mono),
                ],
              ),
              const SizedBox(height: 22),
              DropdownButtonFormField<String>(
                initialValue: remote,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Remote'),
                items: [
                  for (final name in repo.remotes)
                    DropdownMenuItem(value: name, child: Text(name)),
                ],
                onChanged: (value) => setState(() => remote = value!),
              ),
              const SizedBox(height: 16),
              TextField(
                controller: branch,
                onChanged: (_) => setState(() {}),
                decoration: const InputDecoration(
                  labelText: 'Destination branch',
                ),
              ),
              if (!unchanged)
                CheckboxListTile(
                  value: track,
                  onChanged: (value) => setState(() => track = value!),
                  contentPadding: EdgeInsets.zero,
                  controlAffinity: ListTileControlAffinity.leading,
                  title: const Text('Set this branch as upstream'),
                ),
              const SizedBox(height: 12),
              Text(
                known
                    ? 'Update $remote/$target without force pushing.'
                    : 'Push to $remote/$target. Git will create the branch if needed.',
                style: const TextStyle(color: muted),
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
        FilledButton.icon(
          onPressed: target.isEmpty
              ? null
              : () => Navigator.pop(
                  context,
                  BranchPush(
                    source: widget.source,
                    remote: remote,
                    branch: target,
                    track: track && !unchanged,
                  ),
                ),
          icon: const Icon(LucideIcons.arrowUp, size: 15),
          label: const Text('Push'),
        ),
      ],
    );
  }
}
