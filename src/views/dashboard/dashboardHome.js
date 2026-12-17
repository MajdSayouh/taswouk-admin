// Dashboard home (owner, 2026-12-14): «بحاجة لانتباهك» cards, quick actions and «الأكثر طلباً».
// Every number comes from data the dashboard already loads; nothing here calls the API.
import {
  AWAITING_DRIVER_FILTERS,
  buildOrdersListParams,
} from '../orders/ordersListQuery.js'

const ordersLink = (filters) => {
  const query = buildOrdersListParams(filters).toString()
  return query ? `/orders?${query}` : '/orders'
}

/** The orders list showing exactly what a card counts. */
export const ATTENTION_LINKS = Object.freeze({
  pendingOrders: ordersLink({ tab: 'pending' }),
  awaitingDriver: ordersLink(AWAITING_DRIVER_FILTERS),
  moderation: '/moderation',
  externalInvoices: '/external-invoices',
})

/**
 * @typedef {{ key: string, count: number, loading: boolean, to: string }} AttentionCard
 */

/**
 * The cards for this user: sellers only have new orders to accept (they cannot assign drivers,
 * review products or price global orders).
 * @param {{ isAdmin: boolean, counts: Record<string, number | undefined>, loading?: Record<string, boolean | undefined> }} args
 * @returns {AttentionCard[]}
 */
export function attentionCards({ isAdmin, counts, loading = {} }) {
  const keys = isAdmin ? ['pendingOrders', 'awaitingDriver', 'moderation', 'externalInvoices'] : ['pendingOrders']
  return keys.map((key) => {
    const n = Number(counts[key])
    return {
      key,
      count: Number.isFinite(n) && n > 0 ? n : 0,
      loading: Boolean(loading[key]),
      to: ATTENTION_LINKS[key],
    }
  })
}

/**
 * Shortcuts, each where its page already allows it: products, stores and coupons can be created by
 * sellers too (their list pages show the same buttons); notifications and merchants are admin only.
 * @param {boolean} isAdmin
 * @returns {{ key: string, to: string }[]}
 */
export function quickActions(isAdmin) {
  const all = [
    { key: 'newProduct', to: '/products/create' },
    { key: 'newStore', to: '/stores/create' },
    { key: 'newCoupon', to: '/coupons/create' },
  ]
  return isAdmin
    ? [...all, { key: 'sendNotification', to: '/notifications/send' }, { key: 'merchants', to: '/merchants' }]
    : all
}

/**
 * Keeps a seller's own products: those of the stores their product list shows, or in it.
 * (A seller's product list holds only their products; it may be paged, so stores count too.)
 * @param {{ id?: unknown, storeId?: unknown }[]} productRows
 * @returns {(stat: import('../../query/fetchers/orderLineStats.js').ProductOrderStat) => boolean}
 */
export function sellerItemFilter(productRows) {
  const productIds = new Set()
  const storeIds = new Set()
  for (const p of productRows) {
    if (p?.id != null && String(p.id) !== '') productIds.add(String(p.id))
    if (p?.storeId != null && String(p.storeId) !== '') storeIds.add(String(p.storeId))
  }
  return (stat) =>
    (stat.storeId != null && storeIds.has(stat.storeId)) ||
    (stat.productId != null && productIds.has(stat.productId))
}

/**
 * «الأكثر طلباً»: the top of the per-product totals fetchOrdersList worked out (cancelled orders and
 * cancelled store parts left out, see orderLineStats.js), for this user.
 * @param {import('../../query/fetchers/orderLineStats.js').ProductOrderStat[]} lineStats — most ordered first
 * @param {{ limit?: number, keep?: (stat: import('../../query/fetchers/orderLineStats.js').ProductOrderStat) => boolean }} [options]
 */
export function mostOrderedProducts(lineStats, { limit = 5, keep } = {}) {
  const rows = keep ? lineStats.filter(keep) : lineStats
  return rows.slice(0, limit)
}
