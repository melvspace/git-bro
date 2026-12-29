import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../ui_kit/tokens.dart';

class SearchField extends StatefulWidget {
  const SearchField({
    super.key,
    required this.hint,
    required this.onChanged,
    this.controller,
    this.focusNode,
    this.icon = LucideIcons.search,
    this.clearLabel = 'Clear search',
    this.trailing,
  });

  final String hint, clearLabel;
  final IconData icon;
  final ValueChanged<String> onChanged;
  final TextEditingController? controller;
  final FocusNode? focusNode;
  final Widget? trailing;

  @override
  State<SearchField> createState() => _SearchFieldState();
}

class _SearchFieldState extends State<SearchField> {
  final internal = TextEditingController();
  final internalFocus = FocusNode();
  TextEditingController get controller => widget.controller ?? internal;
  FocusNode get focus => widget.focusNode ?? internalFocus;

  @override
  void dispose() {
    internal.dispose();
    internalFocus.dispose();
    super.dispose();
  }

  void clear() {
    controller.clear();
    widget.onChanged('');
  }

  @override
  Widget build(BuildContext context) => CallbackShortcuts(
    bindings: {
      const SingleActivator(LogicalKeyboardKey.escape): () {
        clear();
        focus.unfocus();
      },
    },
    child: GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: focus.requestFocus,
      child: ListenableBuilder(
        listenable: focus,
        builder: (_, child) => Container(
          height: 38,
          padding: const EdgeInsets.only(left: 12, right: 6),
          decoration: BoxDecoration(
            color: base,
            border: Border(
              bottom: BorderSide(
                color: focus.hasFocus ? accent : Colors.transparent,
              ),
            ),
          ),
          child: Row(
            children: [
              Icon(
                widget.icon,
                size: 15,
                color: focus.hasFocus ? ink : muted,
              ),
              const SizedBox(width: 9),
              Expanded(child: child!),
              ValueListenableBuilder(
                valueListenable: controller,
                builder: (_, value, _) => value.text.isEmpty
                    ? const SizedBox.shrink()
                    : IconButton(
                        tooltip: widget.clearLabel,
                        onPressed: clear,
                        icon: const Icon(LucideIcons.x, size: 14),
                      ),
              ),
              if (widget.trailing != null)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                  child: widget.trailing,
                ),
            ],
          ),
        ),
        child: ValueListenableBuilder(
          valueListenable: controller,
          builder: (_, value, input) => Stack(
            alignment: Alignment.centerLeft,
            children: [
              if (value.text.isEmpty)
                IgnorePointer(
                  child: Text(
                    widget.hint,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: hintStyle,
                  ),
                ),
              input!,
            ],
          ),
          child: Semantics(
            label: widget.hint,
            child: TextField(
              controller: controller,
              focusNode: focus,
              style: bodyStyle,
              cursorHeight: 16,
              cursorWidth: 1.5,
              decoration: null,
              onChanged: widget.onChanged,
            ),
          ),
        ),
      ),
    ),
  );
}
