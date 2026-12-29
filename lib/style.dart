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

const sectionStyle = TextStyle(
  fontSize: 11,
  letterSpacing: 0.8,
  fontWeight: FontWeight.w700,
  color: muted,
);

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

class DragLabel extends StatelessWidget {
  const DragLabel({super.key, required this.text, required this.icon});

  final String text;
  final IconData icon;

  @override
  Widget build(BuildContext context) => Material(
    borderRadius: BorderRadius.circular(6),
    color: edge,
    elevation: 8,
    child: Container(
      padding: const EdgeInsets.all(10),
      constraints: const BoxConstraints(maxWidth: 300),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 16, color: accent),
          const SizedBox(width: 8),
          Flexible(
            child: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis),
          ),
        ],
      ),
    ),
  );
}

class SplitHandle extends StatefulWidget {
  const SplitHandle({
    super.key,
    required this.axis,
    required this.onDrag,
    required this.onReset,
    this.onEnd,
  });

  final Axis axis;
  final ValueChanged<double> onDrag;
  final VoidCallback onReset;
  final VoidCallback? onEnd;

  @override
  State<SplitHandle> createState() => _SplitHandleState();
}

class _SplitHandleState extends State<SplitHandle> {
  bool hover = false;

  @override
  Widget build(BuildContext context) {
    final horizontal = widget.axis == Axis.horizontal;

    return MouseRegion(
      cursor: horizontal
          ? SystemMouseCursors.resizeColumn
          : SystemMouseCursors.resizeRow,
      onEnter: (_) => setState(() => hover = true),
      onExit: (_) => setState(() => hover = false),
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onDoubleTap: widget.onReset,
        onPanEnd: (_) => widget.onEnd?.call(),
        onPanUpdate: (event) =>
            widget.onDrag(horizontal ? event.delta.dx : event.delta.dy),
        child: SizedBox(
          width: horizontal ? 7 : double.infinity,
          height: horizontal ? double.infinity : 7,
          child: Center(
            child: Container(
              color: hover ? accent : edge,
              width: horizontal ? 1 : double.infinity,
              height: horizontal ? double.infinity : 1,
            ),
          ),
        ),
      ),
    );
  }
}
