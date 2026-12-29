import 'package:flutter/material.dart';

const base = Color(0xff17181b);
const panel = Color(0xff1e2024);
const raised = Color(0xff282b30);
const edge = Color(0xff34373e);
const border = Color(0xff42454c);
const hoverFill = Color(0xff393c43);
const hoverOverlay = Color(0x14ebedf0);
const pressOverlay = Color(0x22ebedf0);
const focusOverlay = Color(0x29ff775d);
const muted = Color(0xffa4a8b1);
const ink = Color(0xffebedf0);
const accent = Color(0xffff775d);
const green = Color(0xff85cda0);
const blue = Color(0xff87b4ed);
const silver = Color(0xffc2c7d0);
const chartColors = [
  Color(0xff639ff0),
  Color(0xff74bf8f),
  Color(0xffed896f),
  Color(0xffcc7892),
  Color(0xff94a9c2),
  Color(0xffa4bc76),
];

const divider = Divider(height: 1);
const vertical = VerticalDivider(width: 1);
const controlRadius = BorderRadius.all(Radius.circular(6));
const popupRadius = BorderRadius.all(Radius.circular(8));
const controlShape = RoundedRectangleBorder(borderRadius: controlRadius);
const popupShape = RoundedRectangleBorder(
  borderRadius: popupRadius,
  side: BorderSide(color: border),
);

const bodyStyle = TextStyle(
  fontSize: 13,
  height: 1.4,
  color: ink,
);
const controlStyle = TextStyle(
  fontSize: 13,
  height: 1.25,
  fontWeight: FontWeight.w500,
);
const captionStyle = TextStyle(
  fontSize: 12,
  height: 1.4,
  color: muted,
);
const hintStyle = TextStyle(
  fontSize: 13,
  height: 1.4,
  color: muted,
);
const titleStyle = TextStyle(
  fontSize: 16,
  height: 1.35,
  fontWeight: FontWeight.w600,
  color: ink,
);
const sectionStyle = TextStyle(
  fontSize: 11,
  letterSpacing: 0.8,
  fontWeight: FontWeight.w700,
  color: muted,
);
const mono = TextStyle(
  fontFamily: 'JetBrains Mono',
  fontFamilyFallback: ['SF Mono', 'Consolas', 'DejaVu Sans Mono', 'monospace'],
  fontSize: 12,
  height: 1.4,
);
