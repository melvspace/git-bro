import 'package:flutter/material.dart';

import 'tokens.dart';

ThemeData graphiteTheme() => ThemeData(
  brightness: Brightness.dark,
  scaffoldBackgroundColor: base,
  colorScheme: const ColorScheme.dark(
    primary: accent,
    onPrimary: base,
    surface: panel,
    onSurface: ink,
    surfaceContainerHigh: raised,
    outlineVariant: edge,
  ),
  dividerColor: edge,
  dividerTheme: const DividerThemeData(color: edge),
  visualDensity: VisualDensity.compact,
  textTheme: const TextTheme(bodyMedium: TextStyle(fontSize: 13)),
  textButtonTheme: TextButtonThemeData(
    style: TextButton.styleFrom(
      foregroundColor: ink,
      textStyle: const TextStyle(fontSize: 13),
    ),
  ),
  inputDecorationTheme: const InputDecorationTheme(
    filled: true,
    fillColor: base,
    isDense: true,
    border: OutlineInputBorder(),
  ),
);
