/**
 * «طلب جديد» on the dashboard (owner, 2026-12-12): customer service had no sign
 * of an order nobody had picked up. The orders link counts what is still
 * «قيد الانتظار», and a newly placed order rings.
 *
 * Several open tabs must not ring several times for one order, so the last
 * order rung for is kept in localStorage, shared by every tab of the browser.
 * Every tab still shows its own toast: the one that rang may be hidden.
 */

export const NEW_ORDERS_POLL_MS = 20_000
export const NEW_ORDERS_LIST_LIMIT = 10

const RUNG_KEY = 'taswouk_new_orders_rung_at'
const SOUND_KEY = 'taswouk_new_orders_sound'

function defaultStorage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function toMs(value) {
  if (value == null || value === '') return null
  const ms = Date.parse(String(value))
  return Number.isNaN(ms) ? null : ms
}

/**
 * @param {unknown} data — GET /api/pending-orders
 * @returns {{ count: number, newestAt: number | null, latest: Array<{ number: string, customerName: string, sellers: string[], createdAt: number }> }}
 */
export function normalizePendingOrders(data) {
  const raw = data && typeof data === 'object' ? /** @type {Record<string, any>} */ (data) : {}
  const count = Number(raw.count)
  const latest = (Array.isArray(raw.latest) ? raw.latest : [])
    .map((o) => ({
      number: String(o?.number ?? ''),
      customerName: String(o?.customer_name ?? ''),
      sellers: Array.isArray(o?.sellers) ? o.sellers.map(String).filter(Boolean) : [],
      createdAt: toMs(o?.created_at),
    }))
    .filter((o) => o.number && o.createdAt != null)
  return {
    count: Number.isFinite(count) && count > 0 ? count : 0,
    newestAt: toMs(raw.newest_at),
    latest,
  }
}

/**
 * The orders placed after `sinceMs`, newest first.
 * @param {ReturnType<typeof normalizePendingOrders>['latest']} latest
 * @param {number} sinceMs
 */
export function ordersSince(latest, sinceMs) {
  return latest.filter((o) => o.createdAt > sinceMs).sort((a, b) => b.createdAt - a.createdAt)
}

/**
 * True when there may be more new orders than the list carried: every listed
 * order is new and the server counts more.
 */
export function hasMoreNew(fresh, pending) {
  return fresh.length > 0 && fresh.length === pending.latest.length && pending.count > fresh.length
}

/** @returns {number | null} the newest order any tab of this browser rang for */
export function readRungAt(storage = defaultStorage()) {
  const raw = storage?.getItem(RUNG_KEY)
  if (raw == null || raw === '') return null
  const ms = Number(raw)
  return Number.isFinite(ms) ? ms : null
}

export function writeRungAt(ms, storage = defaultStorage()) {
  try {
    storage?.setItem(RUNG_KEY, String(ms))
  } catch {
    /* private mode / quota: the tab still rings, others may ring too */
  }
}

/**
 * Take the ring for orders up to `newestMs`: true for the first tab to ask,
 * false for any tab after it (or when nothing newer than the last ring).
 */
export function claimRing(newestMs, storage = defaultStorage()) {
  const rung = readRungAt(storage)
  if (rung != null && rung >= newestMs) return false
  writeRungAt(newestMs, storage)
  return true
}

/** Ringing is on unless this browser turned it off. */
export function isRingEnabled(storage = defaultStorage()) {
  return storage?.getItem(SOUND_KEY) !== 'off'
}

export function setRingEnabled(enabled, storage = defaultStorage()) {
  try {
    storage?.setItem(SOUND_KEY, enabled ? 'on' : 'off')
  } catch {
    /* ignore */
  }
}

/**
 * One line per order for the toast: «C-2237 · رقية الحزوري · TREND MALL».
 * @param {ReturnType<typeof normalizePendingOrders>['latest'][number]} order
 */
export function orderLine(order) {
  return [order.number, order.customerName, order.sellers.join('، ')].filter(Boolean).join(' · ')
}
