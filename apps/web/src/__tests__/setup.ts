// jsdom lacks PointerEvent and CSSStyleSheet.replaceSync (used by @pierre/diffs shadow DOM).
if (typeof globalThis.PointerEvent === 'undefined') {
  globalThis.PointerEvent = MouseEvent as unknown as typeof PointerEvent
}

if (
  typeof CSSStyleSheet !== 'undefined' &&
  typeof CSSStyleSheet.prototype.replaceSync !== 'function'
) {
  CSSStyleSheet.prototype.replaceSync = function () {}
}
