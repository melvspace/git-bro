import 'package:flutter/material.dart';

import 'tokens.dart';

ThemeData graphiteTheme() {
  const overlay = WidgetStateProperty<Color?>.fromMap({
    WidgetState.disabled: Colors.transparent,
    WidgetState.pressed: pressOverlay,
    WidgetState.focused: focusOverlay,
    WidgetState.hovered: hoverOverlay,
    WidgetState.any: Colors.transparent,
  });
  const input = OutlineInputBorder(
    borderRadius: controlRadius,
    borderSide: BorderSide(color: border),
  );

  return ThemeData(
    brightness: Brightness.dark,
    scaffoldBackgroundColor: base,
    colorScheme: const ColorScheme.dark(
      primary: accent,
      onPrimary: base,
      primaryContainer: raised,
      onPrimaryContainer: ink,
      secondary: blue,
      onSecondary: base,
      secondaryContainer: edge,
      onSecondaryContainer: ink,
      tertiary: green,
      error: accent,
      surface: panel,
      onSurface: ink,
      onSurfaceVariant: muted,
      surfaceContainerLowest: base,
      surfaceContainerLow: panel,
      surfaceContainer: panel,
      surfaceContainerHigh: raised,
      surfaceContainerHighest: hoverFill,
      surfaceTint: Colors.transparent,
      outline: border,
      outlineVariant: edge,
    ),
    splashFactory: NoSplash.splashFactory,
    hoverColor: hoverOverlay,
    focusColor: focusOverlay,
    highlightColor: pressOverlay,
    dividerColor: edge,
    dividerTheme: const DividerThemeData(color: edge, thickness: 1),
    visualDensity: VisualDensity.compact,
    materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
    textTheme: const TextTheme(
      bodyMedium: bodyStyle,
      bodyLarge: bodyStyle,
      bodySmall: captionStyle,
      titleLarge: titleStyle,
      titleMedium: controlStyle,
      titleSmall: controlStyle,
      labelLarge: controlStyle,
      labelMedium: captionStyle,
    ),
    iconTheme: const IconThemeData(size: 16, color: muted),
    iconButtonTheme: IconButtonThemeData(
      style: IconButton.styleFrom(
        shape: controlShape,
        padding: const EdgeInsets.all(6),
        minimumSize: const Size.square(36),
        foregroundColor: muted,
        iconSize: 16,
      ).copyWith(overlayColor: overlay),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: ink,
        minimumSize: const Size(40, 38),
        padding: const EdgeInsets.symmetric(horizontal: 12),
        shape: controlShape,
        textStyle: controlStyle,
        iconSize: 16,
      ).copyWith(overlayColor: overlay),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(68, 40),
        padding: const EdgeInsets.symmetric(horizontal: 18),
        shape: controlShape,
        textStyle: controlStyle,
        iconSize: 16,
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(68, 40),
        padding: const EdgeInsets.symmetric(horizontal: 18),
        side: const BorderSide(color: border),
        foregroundColor: ink,
        shape: controlShape,
        textStyle: controlStyle,
        iconSize: 16,
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: base,
      isDense: true,
      hintStyle: hintStyle,
      labelStyle: hintStyle,
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
      border: input,
      enabledBorder: input,
      focusedBorder: input.copyWith(
        borderSide: const BorderSide(color: accent),
      ),
    ),
    checkboxTheme: CheckboxThemeData(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(4)),
      side: const BorderSide(color: muted, width: 1.4),
    ),
    dialogTheme: const DialogThemeData(
      backgroundColor: panel,
      elevation: 12,
      surfaceTintColor: Colors.transparent,
      shape: popupShape,
      titleTextStyle: titleStyle,
      contentTextStyle: bodyStyle,
      actionsPadding: EdgeInsets.fromLTRB(
        16,
        0,
        16,
        16,
      ),
    ),
    listTileTheme: const ListTileThemeData(
      dense: true,
      iconColor: muted,
      titleTextStyle: controlStyle,
      subtitleTextStyle: captionStyle,
      horizontalTitleGap: 10,
      minLeadingWidth: 18,
      minVerticalPadding: 8,
    ),
    tooltipTheme: TooltipThemeData(
      decoration: const ShapeDecoration(shape: popupShape, color: raised),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      textStyle: captionStyle.copyWith(color: ink),
      constraints: const BoxConstraints(maxWidth: 420),
      waitDuration: const Duration(milliseconds: 500),
      showDuration: const Duration(seconds: 4),
    ),
    snackBarTheme: const SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: raised,
      contentTextStyle: bodyStyle,
      closeIconColor: muted,
      shape: popupShape,
      elevation: 10,
    ),
    textSelectionTheme: TextSelectionThemeData(
      cursorColor: accent,
      selectionColor: blue.withValues(alpha: 0.28),
    ),
  );
}
