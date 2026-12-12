/**
 * Pinning a store at the head of the customer lists (PUT /api/stores/{id}/pin).
 * The backend ranks the lists (`stores/ranking.py`): pinned first (1, 2, …), then
 * most delivered orders in the last 30 days, then all delivered orders, then newest.
 */

export const MAX_PIN_ORDER = 999

/**
 * The pin position typed by the admin, or null when it is not a whole number in range.
 * @param {unknown} value
 * @returns {number | null}
 */
export function parsePinOrderInput(value) {
  const trimmed = String(value ?? '').trim()
  if (!/^\d+$/.test(trimmed)) return null
  const n = Number(trimmed)
  return n >= 1 && n <= MAX_PIN_ORDER ? n : null
}

/**
 * Today as `YYYY-MM-DD` in the browser's own calendar, for the date input's `min`.
 * @param {Date} [now]
 */
export function todayIso(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/**
 * An end date the backend would refuse (already past). Empty is fine: no end.
 * @param {string} value — `YYYY-MM-DD` or ''
 * @param {string} today — `YYYY-MM-DD`
 */
export function isPastPinDate(value, today) {
  return Boolean(value) && value < today
}

/**
 * What the pin card says about the store's current pin, as an i18n key and its params.
 * `isPinned` comes from the server, which reads the end date in Damascus time.
 *
 * @param {{ pinOrder: number | null, pinnedUntil: string | null, isPinned: boolean }} store
 * @returns {{ key: string, params?: Record<string, unknown> }}
 */
export function pinStatus({ pinOrder, pinnedUntil, isPinned }) {
  if (pinOrder == null) return { key: 'stores.pin.statusNone' }
  if (!isPinned) return { key: 'stores.pin.statusExpired', params: { date: pinnedUntil } }
  if (pinnedUntil) {
    return { key: 'stores.pin.statusPinnedUntil', params: { order: pinOrder, date: pinnedUntil } }
  }
  return { key: 'stores.pin.statusPinned', params: { order: pinOrder } }
}
