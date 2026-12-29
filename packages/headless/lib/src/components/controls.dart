import 'package:flutter/material.dart';

import '../ui_kit/tokens.dart';

Widget label(String value) => Padding(
  padding: const EdgeInsets.fromLTRB(14, 16, 10, 8),
  child: Text(value.toUpperCase(), style: sectionStyle),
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
