import 'package:flutter/material.dart';

import '../ui_kit/tokens.dart';

Future<String?> prompt(
  BuildContext context,
  String title, {
  String? field,
  String? description,
  String initialValue = '',
  String confirm = 'Continue',
}) {
  var value = initialValue;

  return showDialog<String>(
    context: context,
    builder: (context) {
      void submit() {
        if (field == null || value.trim().isNotEmpty) {
          Navigator.pop(context, value.trim());
        }
      }

      return AlertDialog(
        scrollable: true,
        titlePadding: const EdgeInsets.fromLTRB(
          20,
          18,
          20,
          0,
        ),
        contentPadding: const EdgeInsets.all(20),
        title: Text(title),
        content: SizedBox(
          width: 380,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (description != null) SelectableText(description),
              if (field != null && description != null)
                const SizedBox(height: 12),
              if (field != null)
                TextFormField(
                  initialValue: initialValue,
                  autofocus: true,
                  decoration: InputDecoration(labelText: field),
                  onChanged: (s) => value = s,
                  onFieldSubmitted: (_) => submit(),
                ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
          FilledButton(onPressed: submit, child: Text(confirm)),
        ],
      );
    },
  );
}

void notice(BuildContext context, Object message) {
  ScaffoldMessenger.of(context)
    ..clearSnackBars()
    ..showSnackBar(SnackBar(content: Text('$message'), showCloseIcon: true));
}

class DragLabel extends StatelessWidget {
  const DragLabel({super.key, required this.text, required this.icon});

  final String text;
  final IconData icon;

  @override
  Widget build(BuildContext context) => Material(
    shape: popupShape,
    color: edge,
    elevation: 8,
    child: Container(
      padding: const EdgeInsets.all(10),
      constraints: const BoxConstraints(maxWidth: 300),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            icon,
            size: 16,
            color: accent,
          ),
          const SizedBox(width: 8),
          Flexible(
            child: Text(
              text,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ),
        ],
      ),
    ),
  );
}
