import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../ui_kit/tokens.dart';
import 'split_handle.dart';

class SidebarSection {
  const SidebarSection({
    required this.id,
    required this.header,
    required this.child,
    required this.rowHeight,
    required this.rowCount,
  }) : assert(rowHeight > 0),
       assert(rowCount >= 0);

  final String id;
  final Widget Function(bool open) header;
  final Widget child;
  final double rowHeight;
  final int rowCount;

  double get extent => rowCount * rowHeight;
}

class SectionColumn extends StatefulWidget {
  const SectionColumn({
    super.key,
    required this.sections,
    this.preferred,
    this.weights = const {},
    this.onResize,
  });

  final List<SidebarSection> sections;
  final String? preferred;
  final Map<String, double> weights;
  final ValueChanged<Map<String, double>>? onResize;

  @override
  State<SectionColumn> createState() => _SectionColumnState();
}

class _SectionColumnState extends State<SectionColumn> {
  late final weights = Map.of(widget.weights);

  // Reserve one complete row in each open section. Short lists return their
  // unused share to the longer lists so a single remote costs just one row.
  Map<SidebarSection, double> distribute(
    List<SidebarSection> open,
    double available,
  ) {
    final sizes = {for (final pane in open) pane: pane.rowHeight};
    var free = available - sizes.values.fold(0.0, (a, b) => a + b);
    final growing = open.where((pane) => pane.rowCount > 1).toList();

    // Fill the shortest list one row at a time until the user moves a split.
    // Only the last scrollable pane can end up with a partial row.
    if (weights.isEmpty) {
      while (free > 0 && growing.isNotEmpty) {
        SidebarSection? shortest;

        for (final pane in growing) {
          if (pane.rowHeight > free) continue;

          if (shortest == null || sizes[pane]! < sizes[shortest]!) {
            shortest = pane;
          }
        }

        final pane = shortest ?? growing.last;
        final extra = math.min(pane.rowHeight, free);
        sizes[pane] = sizes[pane]! + extra;
        free -= extra;

        if (sizes[pane]! >= pane.extent) growing.remove(pane);
      }

      return sizes;
    }

    double weight(SidebarSection pane) {
      final value = weights[pane.id];

      return value != null && value.isFinite && value > 0 ? value : 1;
    }

    while (free > 0.01 && growing.isNotEmpty) {
      final total = growing.fold(0.0, (sum, pane) => sum + weight(pane));
      final share = free / total;

      for (final pane in growing) {
        final size = sizes[pane]!;
        final extra = math.min(pane.extent - size, share * weight(pane));
        sizes[pane] = size + extra;
        free -= extra;
      }

      growing.removeWhere((pane) => sizes[pane]! >= pane.extent);
    }

    return sizes;
  }

  Widget layout(double height, double headerHeight) {
    final sections = widget.sections;
    final available = height - headerHeight * sections.length;
    final open = sections.where((pane) => pane.rowCount > 0).toList();
    final minimum = open.fold(0.0, (sum, pane) => sum + pane.rowHeight);

    if (available < minimum && open.isNotEmpty) {
      final preferred = open.where((p) => p.id == widget.preferred).firstOrNull;
      final keep = preferred ?? open.first;
      open.removeWhere((pane) => pane != keep);
    }

    final sizes = distribute(open, available);
    final children = <Widget>[];
    final handles = <Widget>[];
    final flexible = open.where((pane) => pane.rowCount > 1).toList();
    var y = 0.0;

    for (final pane in sections) {
      final size = sizes[pane];
      children.add(
        SizedBox(
          key: ValueKey('header:${pane.id}'),
          height: headerHeight,
          child: Column(
            children: [
              if (y > 0) divider,
              Expanded(child: pane.header(size != null)),
            ],
          ),
        ),
      );
      y += headerHeight;

      if (size == null) continue;

      children.add(
        SizedBox(
          key: ValueKey('body:${pane.id}'),
          height: size,
          child: pane.child,
        ),
      );
      y += size;

      final index = flexible.indexOf(pane);

      if (index < 0 || index + 1 == flexible.length) continue;

      final next = flexible[index + 1];
      final other = sizes[next]!;
      final up = math.min(size - pane.rowHeight, next.extent - other);
      final down = math.min(other - next.rowHeight, pane.extent - size);

      if (up + down < 0.01) continue;

      var shift = 0.0;

      handles.add(
        SplitHandle(
          key: ValueKey('split:${pane.id}'),
          axis: Axis.vertical,
          offset: y,
          onDrag: (delta) {
            shift = (shift + delta).clamp(-up, down);

            setState(() {
              sizes[pane] = size + shift;
              sizes[next] = other - shift;
              final spare = flexible.fold(
                0.0,
                (sum, part) => sum + sizes[part]! - part.rowHeight,
              );

              for (final part in flexible) {
                final share = (sizes[part]! - part.rowHeight) / spare;
                weights[part.id] = math.max(0.0001, share * flexible.length);
              }
            });
          },
          onEnd: () => widget.onResize?.call(weights),
          onReset: () {
            setState(weights.clear);
            widget.onResize?.call(weights);
          },
        ),
      );
    }

    return Stack(
      fit: StackFit.expand,
      children: [
        Column(children: children),
        ...handles,
      ],
    );
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (_, box) {
      final sections = widget.sections;
      final tallest = sections
          .where((pane) => pane.rowCount > 0)
          .fold(
            0.0,
            (height, pane) => math.max(height, pane.rowHeight),
          );
      final header = box.maxHeight < sections.length * 28 + tallest
          ? 22.0
          : 28.0;
      final minimum = sections.length * header + tallest;

      if (box.maxHeight >= minimum) return layout(box.maxHeight, header);

      return SingleChildScrollView(
        child: SizedBox(height: minimum, child: layout(minimum, header)),
      );
    },
  );
}
