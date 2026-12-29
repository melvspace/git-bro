import 'package:flutter/material.dart';

const base = Color(0xff17181b);
const panel = Color(0xff1e2024);
const raised = Color(0xff282b30);
const edge = Color(0xff34373e);
const muted = Color(0xffa4a8b1);
const ink = Color(0xffebedf0);
const accent = Color(0xffff775d);
const green = Color(0xff83d89c);
const blue = Color(0xff79adff);
const mono = TextStyle(fontFamily: 'monospace', fontSize: 12);
const divider = Divider(height: 1);
const vertical = VerticalDivider(width: 1);

Widget label(String value) => Padding(
  padding: const EdgeInsets.fromLTRB(14, 16, 10, 8),
  child: Text(
    value.toUpperCase(),
    style: const TextStyle(
      fontSize: 11,
      letterSpacing: 1,
      fontWeight: FontWeight.w700,
      color: muted,
    ),
  ),
);

Widget action(String text, IconData icon, VoidCallback? onTap) =>
    TextButton.icon(
      onPressed: onTap,
      icon: Icon(icon, size: 17),
      label: Text(text),
    );

Widget item({
  required String title,
  required IconData icon,
  required VoidCallback onTap,
  Widget? trailing,
  bool active = false,
  Color color = muted,
  VoidCallback? onMenu,
}) => Material(
  color: active ? raised : Colors.transparent,
  child: InkWell(
    onTap: onTap,
    onSecondaryTap: onMenu,
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12),
      child: SizedBox(
        height: 34,
        child: Row(
          children: [
            Icon(icon, size: 16, color: color),
            const SizedBox(width: 9),
            Expanded(
              child: Tooltip(
                message: title,
                child: Text(title, overflow: TextOverflow.ellipsis),
              ),
            ),
            ?trailing,
          ],
        ),
      ),
    ),
  ),
);

Future<String?> prompt(
  BuildContext context,
  String title, {
  String? field,
  String? description,
  String confirm = 'Continue',
}) {
  var value = '';

  return showDialog<String>(
    context: context,
    builder: (context) {
      void submit() {
        if (field == null || value.trim().isNotEmpty) {
          Navigator.pop(context, value.trim());
        }
      }

      return AlertDialog(
        title: Text(title),
        content: SizedBox(
          width: 380,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (description != null) Text(description),
              if (field != null)
                TextField(
                  autofocus: true,
                  decoration: InputDecoration(labelText: field),
                  onChanged: (s) => value = s,
                  onSubmitted: (_) => submit(),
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
