import 'package:flutter/material.dart';

import '../behavior/anchored_menu.dart';
import '../ui_kit/tokens.dart';

class MenuCommand<T extends Object> {
  const MenuCommand({
    required this.value,
    required this.label,
    required this.icon,
    this.help,
    this.shortcut,
    this.iconColor = muted,
    this.enabled = true,
    this.destructive = false,
    this.dividerBefore = false,
  });

  final T value;
  final Color iconColor;
  final String label;
  final IconData icon;
  final String? help, shortcut;
  final bool enabled, destructive, dividerBefore;
}

class MenuHeading extends StatelessWidget {
  const MenuHeading({
    super.key,
    required this.title,
    required this.icon,
    this.caption,
    this.color = muted,
  });

  final String title;
  final String? caption;
  final IconData icon;
  final Color color;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
    child: Row(
      children: [
        if (caption != null)
          SizedBox(
            width: 48,
            child: Text(
              caption!.toUpperCase(),
              style: sectionStyle.copyWith(fontSize: 10),
            ),
          ),
        Icon(
          icon,
          size: 14,
          color: color,
        ),
        const SizedBox(width: 8),
        Expanded(
          child: Tooltip(
            message: title,
            child: Text(
              title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontWeight: FontWeight.w600,
                fontSize: 12,
                color: ink,
              ),
            ),
          ),
        ),
      ],
    ),
  );
}

Future<T?> showDesktopMenu<T extends Object>({
  required BuildContext context,
  required Offset position,
  required List<MenuCommand<T>> commands,
  Widget? header,
  double width = 256,
}) async {
  final selected = await showAnchoredMenu<MenuCommand<T>>(
    context: context,
    position: position,
    entries: commands,
    enabled: (entry) => entry.enabled,
    width: width,
    frame: (context, choices) => Material(
      elevation: 10,
      color: raised,
      shadowColor: Colors.black87,
      surfaceTintColor: Colors.transparent,
      textStyle: bodyStyle,
      clipBehavior: Clip.antiAlias,
      shape: popupShape,
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(5),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (header != null) ...[
              const SizedBox(height: 4),
              header,
              const Divider(height: 13),
            ],
            choices,
          ],
        ),
      ),
    ),
    render: (_, entry, active) {
      final color = !entry.enabled
          ? muted.withValues(alpha: 0.55)
          : entry.destructive
          ? accent
          : ink;
      final row = Container(
        height: 32,
        decoration: BoxDecoration(
          color: active ? hoverFill : Colors.transparent,
          borderRadius: BorderRadius.circular(5),
        ),
        padding: const EdgeInsets.symmetric(horizontal: 10),
        child: Row(
          children: [
            Icon(
              entry.icon,
              size: 15,
              color: entry.destructive || !entry.enabled
                  ? color
                  : entry.iconColor,
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                entry.label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(color: color, fontSize: 13),
              ),
            ),
            if (entry.shortcut != null)
              Text(
                entry.shortcut!,
                style: const TextStyle(color: muted, fontSize: 11),
              ),
          ],
        ),
      );

      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (entry.dividerBefore) const Divider(height: 9),
          if (entry.help != null)
            Tooltip(message: entry.help!, child: row)
          else
            row,
        ],
      );
    },
  );

  return selected?.value;
}

typedef ItemMenu<T> = void Function(T item, Offset position);

class MenuAction extends MenuCommand<VoidCallback> {
  const MenuAction(
    String label,
    IconData icon,
    VoidCallback run, {
    super.enabled,
    super.shortcut,
    super.help,
    super.destructive,
    super.iconColor,
    super.dividerBefore,
  }) : super(
         label: label,
         icon: icon,
         value: run,
       );
}

Future<void> showActionMenu({
  required BuildContext context,
  required Offset position,
  required List<MenuAction> actions,
  Widget? header,
  double width = 256,
}) async {
  final chosen = await showDesktopMenu<VoidCallback>(
    context: context,
    position: position,
    commands: actions,
    header: header,
    width: width,
  );

  if (context.mounted) chosen?.call();
}

class MenuTrigger extends StatelessWidget {
  const MenuTrigger({
    super.key,
    required this.tooltip,
    required this.onOpen,
    required this.icon,
  });

  final String tooltip;
  final ValueChanged<Offset> onOpen;
  final IconData icon;

  @override
  Widget build(BuildContext context) => IconButton(
    tooltip: tooltip,
    onPressed: () => onOpen(belowWidget(context)),
    icon: Icon(
      icon,
      size: 15,
      color: muted,
    ),
  );
}
