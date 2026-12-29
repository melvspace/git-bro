import 'dart:async';

import 'package:flutter/widgets.dart';

class ExpandOnHover<T extends Object> extends StatefulWidget {
  const ExpandOnHover({super.key, required this.onExpand, required this.child});

  final VoidCallback onExpand;
  final Widget child;

  @override
  State<ExpandOnHover<T>> createState() => _ExpandOnHoverState<T>();
}

class _ExpandOnHoverState<T extends Object> extends State<ExpandOnHover<T>> {
  Timer? timer;

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => DragTarget<T>(
    onWillAcceptWithDetails: (_) {
      timer?.cancel();
      timer = Timer(const Duration(milliseconds: 450), widget.onExpand);

      return false;
    },
    onLeave: (_) => timer?.cancel(),
    builder: (_, _, _) => widget.child,
  );
}
