import 'package:flutter/material.dart';

const base = Color(0xff17181b);
const panel = Color(0xff1e2024);
const raised = Color(0xff282b30);
const edge = Color(0xff34373e);
const border = Color(0xff42454c);
const hoverFill = Color(0xff393c43);
const muted = Color(0xffa4a8b1);
const ink = Color(0xffebedf0);
const accent = Color(0xffff775d);
const green = Color(0xff83d89c);
const blue = Color(0xff79adff);
const rose = Color(0xffed86ac);
const lime = Color(0xffd0db73);

const divider = Divider(height: 1);
const vertical = VerticalDivider(width: 1);
const controlRadius = BorderRadius.all(Radius.circular(6));
const popupRadius = BorderRadius.all(Radius.circular(8));
const controlShape = RoundedRectangleBorder(borderRadius: controlRadius);
const popupShape = RoundedRectangleBorder(
  borderRadius: popupRadius,
  side: BorderSide(color: border),
);

const bodyStyle = TextStyle(fontSize: 13, height: 1.4, color: ink);
const controlStyle = TextStyle(
  fontSize: 13,
  height: 1.25,
  fontWeight: FontWeight.w500,
);
const captionStyle = TextStyle(fontSize: 12, height: 1.4, color: muted);
const hintStyle = TextStyle(fontSize: 13, height: 1.4, color: muted);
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
