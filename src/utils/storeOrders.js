/** «طلبات المتجر» — pure helpers behind the list of one store's orders. */
import { buildOrdersListParams } from '../views/orders/ordersListQuery.js'

/** The kinds the server lists orders for; an old mall never joined to a store has none. */
export const STORE_ORDERS_KINDS = ['store', 'external_shop']

/** @param {any} raw */
export function mapStoreOrder(raw) {
  return {
    id: raw?.id,
    number: String(raw?.number || raw?.id || ''),
    customerName: raw?.customer?.name ?? '',
    status: String(raw?.status ?? ''),
    createdAt: raw?.created_at ?? null,
    deliveredAt: raw?.delivered_at ?? null,
    amount: Number(raw?.sale ?? 0),
  }
}

/** @param {any} raw */
export function mapStoreOrdersPage(raw) {
  return {
    count: Number(raw?.count ?? 0),
    items: (Array.isArray(raw?.results) ? raw.results : []).map(mapStoreOrder),
  }
}

/**
 * «سجل الطلبات» of one store (owner, 2026-12-27): its own page, linked from the store's products page.
 * @param {string | number} storeId
 */
export function storeOrdersLogPath(storeId) {
  return `/stores/${encodeURIComponent(String(storeId))}/orders`
}

/** The orders page showing this order. @param {{ number: string }} order */
export function storeOrderPath(order) {
  return `/orders?${buildOrdersListParams({ order: order.number })}`
}
