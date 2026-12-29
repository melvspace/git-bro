import 'package:flutter/material.dart';

import '../ui_kit/tokens.dart';

class DesktopToolbar extends StatelessWidget {
  const DesktopToolbar({
    super.key,
    required this.children,
    this.height = 42,
  });

  final List<Widget> children;
  final double height;

  @override
  Widget build(BuildContext context) {
    const shape = WidgetStatePropertyAll(RoundedRectangleBorder());
    final size = WidgetStatePropertyAll(Size.fromHeight(height));
    final theme = Theme.of(context);

    ButtonStyle style(ButtonStyle? base) =>
        (base ?? const ButtonStyle()).copyWith(shape: shape, fixedSize: size);

    return TextButtonTheme(
      data: TextButtonThemeData(style: style(theme.textButtonTheme.style)),
      child: IconButtonTheme(
        data: IconButtonThemeData(style: style(theme.iconButtonTheme.style)),
        child: SizedBox(
          height: height,
          child: Row(children: children),
        ),
      ),
    );
  }
}

Widget label(String value) => Padding(
  padding: const EdgeInsets.fromLTRB(
    14,
    16,
    10,
    8,
  ),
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
  double height = 34,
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
        height: height,
        child: Row(
          children: [
            Icon(
              icon,
              size: 16,
              color: color,
            ),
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
        Icon(
          icon,
          size: 12,
          color: color,
        ),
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

class CountBadge extends StatelessWidget {
  const CountBadge(this.count, {super.key, this.color = muted});

  final int count;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(minWidth: 20),
    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
    decoration: BoxDecoration(
      color: count == 0 ? Colors.transparent : color.withValues(alpha: 0.1),
      borderRadius: controlRadius,
    ),
    child: Text(
      '$count',
      textAlign: TextAlign.center,
      style: mono.copyWith(fontSize: 11, color: count == 0 ? muted : color),
    ),
  );
}
