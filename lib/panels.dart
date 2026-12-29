import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:headless/ui_kit.dart';

import 'preferences.dart';

class WorkspacePanels extends ConsumerStatefulWidget {
  const WorkspacePanels({
    super.key,
    required this.references,
    required this.graph,
    required this.details,
    required this.showRefs,
    required this.showDetails,
    required this.overlay,
    required this.dismiss,
  });

  static const compact = 900.0;
  static const single = 680.0;

  final Widget references, graph, details;
  final bool showRefs, showDetails, overlay;
  final VoidCallback dismiss;

  @override
  ConsumerState<WorkspacePanels> createState() => _WorkspacePanelsState();
}

class _WorkspacePanelsState extends ConsumerState<WorkspacePanels> {
  late final prefs = ref.read(preferencesProvider);
  late double refsWidth = prefs.integer('refsWidth')?.toDouble() ?? 226;
  late double detailsWidth = prefs.integer('detailsWidth')?.toDouble() ?? 0;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (_, box) {
      final width = box.maxWidth;
      final compact = width < WorkspacePanels.compact;
      final single = width < WorkspacePanels.single;
      final leftVisible = !compact && widget.showRefs;
      final minGraph = math.min(380.0, width - 301);
      final maxLeft = math.min(
        480.0,
        width - minGraph - (widget.showDetails ? 302 : 1),
      );
      final left = leftVisible ? refsWidth.clamp(180.0, maxLeft) : 0.0;
      final maxRight = math.min(
        720.0,
        width - minGraph - left - (leftVisible ? 2 : 1),
      );
      final ideal = detailsWidth > 0 ? detailsWidth : width * 0.30;
      final right = single || !widget.showDetails
          ? width
          : ideal.clamp(300.0, maxRight);
      final showGraph = !single || !widget.showDetails;

      return Stack(
        fit: StackFit.expand,
        children: [
          Row(
            children: [
              if (leftVisible) ...[
                SizedBox(width: left, child: widget.references),
                vertical,
              ],
              Expanded(
                child: Offstage(
                  offstage: !showGraph,
                  child: ExcludeFocus(
                    excluding: !showGraph,
                    child: widget.graph,
                  ),
                ),
              ),
              if (widget.showDetails && !single) ...[
                vertical,
                SizedBox(width: right, child: widget.details),
              ],
            ],
          ),
          if (leftVisible)
            SplitHandle(
              offset: left,
              axis: Axis.horizontal,
              onDrag: (delta) => setState(() {
                refsWidth = (left + delta).clamp(180.0, maxLeft);
              }),
              onEnd: () => prefs.save('refsWidth', refsWidth.round()),
              onReset: () {
                setState(() => refsWidth = 226);
                prefs.save('refsWidth', 226);
              },
            ),
          if (widget.showDetails && !single)
            SplitHandle(
              offset: width - right - 1,
              axis: Axis.horizontal,
              onDrag: (delta) => setState(() {
                detailsWidth = (right - delta).clamp(300.0, maxRight);
              }),
              onEnd: () => prefs.save('detailsWidth', detailsWidth.round()),
              onReset: () {
                setState(() => detailsWidth = 0);
                prefs.save('detailsWidth', 0);
              },
            ),
          if (single && widget.showDetails) widget.details,
          if (compact && widget.overlay)
            Positioned(
              top: 0,
              bottom: 0,
              left: 0,
              width: math.min(width, 280),
              child: TapRegion(
                groupId: WorkspacePanels,
                onTapOutside: (_) => widget.dismiss(),
                child: Material(elevation: 8, child: widget.references),
              ),
            ),
        ],
      );
    },
  );
}
