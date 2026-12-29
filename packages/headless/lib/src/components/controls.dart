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

class LabelChip extends StatelessWidget {
  const LabelChip({
    super.key,
    required this.label,
    required this.icon,
    required this.color,
    required this.maxWidth,
  });

  final String label;
  final IconData icon;
  final Color color;
  final double maxWidth;

  @override
  Widget build(BuildContext context) => Container(
    constraints: BoxConstraints(maxWidth: maxWidth),
    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
    decoration: BoxDecoration(
      color: color.withValues(alpha: 0.12),
      borderRadius: BorderRadius.circular(4),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 12, color: color),
        const SizedBox(width: 4),
        Flexible(
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 11,
              height: 1.35,
              color: color,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ],
    ),
  );
}
