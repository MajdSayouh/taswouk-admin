// Ctrl+K / ⌘K opens the page search.

/**
 * `code` is the physical key, so the shortcut also works with the Arabic keyboard layout
 * (where the K key types «ن»).
 * @param {{ key?: string, code?: string, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean, shiftKey?: boolean, repeat?: boolean }} event
 */
export function isNavPaletteShortcut(event) {
  if (!event || event.repeat) return false
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return false
  return event.code === 'KeyK' || String(event.key ?? '').toLowerCase() === 'k'
}

/**
 * @param {string} [platform] — navigator.platform / userAgent
 */
export function navShortcutLabel(platform = globalThis.navigator?.platform ?? '') {
  return /mac|iphone|ipad/i.test(platform) ? '⌘K' : 'Ctrl K'
}
