/**
 * The «الترتيب» menu of the stores list (owner, 2026-12-13). The list is loaded
 * whole, so it sorts in the browser:
 *
 * - `popular` — الأكثر طلباً: the customer app's own order (backend `stores/ranking.py`):
 *   a pin in force first (1, 2, …), then delivered orders in the last 30 days, then
 *   all delivered orders, then newest.
 * - `newest` — الأحدث أولاً: by when the store was added.
 * - `updated` — تم تعديله مؤخراً: by the store's last change (its own fields, not its products).
 */

export const STORE_SORTS = /** @type {const} */ (['newest', 'popular', 'updated'])

/** The menu starts on the app's order: the owner asked for the most ordered first (2026-12-12). */
export const DEFAULT_STORE_SORT = 'popular'

/**
 * @param {string | null | undefined} value — e.g. the `?sort=` query param
 * @returns {'newest' | 'popular' | 'updated'}
 */
export function parseStoreSort(value) {
  return STORE_SORTS.includes(/** @type {never} */ (value)) ? /** @type {never} */ (value) : DEFAULT_STORE_SORT
}

function time(value) {
  const ms = value ? new Date(value).getTime() : NaN
  return Number.isFinite(ms) ? ms : -Infinity
}

function idDesc(a, b) {
  return Number(b.id) - Number(a.id)
}

function pinRank(row) {
  return row.isPinned && row.pinOrder != null ? row.pinOrder : Infinity
}

const COMPARE = {
  newest: (a, b) => time(b.createdAt) - time(a.createdAt) || idDesc(a, b),
  updated: (a, b) => time(b.updatedAt) - time(a.updatedAt) || idDesc(a, b),
  popular: (a, b) =>
    pinRank(a) - pinRank(b) ||
    (b.recentDeliveredOrders ?? 0) - (a.recentDeliveredOrders ?? 0) ||
    (b.deliveredOrders ?? 0) - (a.deliveredOrders ?? 0) ||
    COMPARE.newest(a, b),
}

/**
 * A sorted copy; the rows themselves are left alone.
 * @template {{ id: string, createdAt?: string, updatedAt?: string | null, isPinned?: boolean,
 *   pinOrder?: number | null, recentDeliveredOrders?: number | null, deliveredOrders?: number | null }} T
 * @param {T[]} rows
 * @param {string} sort
 * @returns {T[]}
 */
export function sortStores(rows, sort) {
  const compare = COMPARE[parseStoreSort(sort)]
  return [...(rows ?? [])].sort((a, b) => compare(a, b) || 0)
}
