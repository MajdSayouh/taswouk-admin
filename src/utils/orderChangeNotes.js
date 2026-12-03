/**
 * «تغييرات الطلب» (owner, 2026-12-03): what changed on a local order after it was placed —
 * the customer added, cancelled or swapped something — with an optional signed amount that
 * is for reference only and changes no figure. Backend: /api/order-change-notes.
 */

/** The local sections (backend `orders.finance.LOCAL_TYPES`); the backend has the last word. */
export const LOCAL_STORE_TYPES = new Set(['syrian', 'pharmacy', 'restaurant', 'mall'])

export const NOTE_TEXT_MAX = 1000

/**
 * The store rows of an order that may carry change notes: each local store part (a split
 * cart has one row per store), or the order itself when it has no parts.
 * @param {ReturnType<typeof import('./orderDetail.js').normalizeOrderDetail> | null | undefined} detail
 * @returns {{ orderId: number, storeName: string }[]}
 */
export function localNoteParts(detail) {
  if (!detail || detail.isMock || detail.isExternal) return []
  const parts = Array.isArray(detail.parts) ? detail.parts : []
  if (parts.length > 0) {
    return parts
      .filter((part) => part.orderType === 'store' && part.orderId != null && LOCAL_STORE_TYPES.has(part.storeType))
      .map((part) => ({ orderId: Number(part.orderId), storeName: part.sellerName }))
  }
  const id = Number(detail.id)
  if (detail.orderType === 'store' && LOCAL_STORE_TYPES.has(detail.storeType) && Number.isInteger(id) && id > 0) {
    return [{ orderId: id, storeName: detail.storeName }]
  }
  return []
}

/**
 * The amount the form sends: a signed decimal string, or `null` when none was typed.
 * @param {'+' | '-'} sign
 * @param {number | string | null | undefined} value
 * @returns {string | null}
 */
export function signedAmount(sign, value) {
  if (value == null || String(value).trim() === '') return null
  const amount = Math.abs(Number(value))
  if (!Number.isFinite(amount) || amount === 0) return null
  return `${sign === '-' ? '-' : ''}${amount.toFixed(2)}`
}

/**
 * @param {unknown} value — the API's decimal string, or null
 * @returns {number | null}
 */
export function deltaNumber(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) && n !== 0 ? n : null
}

/**
 * «+250 SYP» / «−100.5 SYP»; '' when there is none.
 * @param {unknown} value
 */
export function formatDelta(value) {
  const n = deltaNumber(value)
  if (n == null) return ''
  const abs = Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 })
  return `${n > 0 ? '+' : '−'}${abs} SYP`
}

/** @param {Date} date */
function isoDay(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export const DATE_PRESETS = /** @type {const} */ (['today', 'last7', 'last30'])

/**
 * The days a preset covers, both ends included, as YYYY-MM-DD.
 * @param {'today' | 'last7' | 'last30'} preset
 * @param {Date} [now]
 * @returns {{ dateFrom: string, dateTo: string }}
 */
export function presetRange(preset, now = new Date()) {
  const days = preset === 'last30' ? 30 : preset === 'last7' ? 7 : 1
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1))
  return { dateFrom: isoDay(from), dateTo: isoDay(now) }
}
