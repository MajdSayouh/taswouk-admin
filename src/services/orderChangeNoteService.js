/**
 * «تغييرات الطلب» — admin only (/api/order-change-notes). A note is a log entry: written
 * once, never edited or deleted, so there is no update/delete call here. Its amount is for
 * reference only and changes no total, cost or settlement.
 */
import { apiClient } from './apiClient.js'

/**
 * GET /api/order-change-notes/orders/{order_id} — `local` says whether the order takes notes.
 * @param {number | string} orderId — a store row id (a split cart has one per store)
 * @returns {Promise<{ order_id: number, local: boolean, items: unknown[] }>}
 */
export async function getOrderChangeNotes(orderId, options = {}) {
  const { data } = await apiClient.get(`/api/order-change-notes/orders/${orderId}`, {
    signal: options.signal,
  })
  return {
    order_id: Number(data?.order_id ?? orderId),
    local: Boolean(data?.local),
    items: Array.isArray(data?.items) ? data.items : [],
  }
}

/**
 * POST /api/order-change-notes/orders/{order_id}
 * @param {number | string} orderId
 * @param {{ text: string, amount_delta: string | null }} payload — `amount_delta` signed, SYP
 */
export async function addOrderChangeNote(orderId, payload) {
  const { data } = await apiClient.post(`/api/order-change-notes/orders/${orderId}`, payload)
  return data
}

/**
 * GET /api/order-change-notes — every note, newest first.
 * @param {{ dateFrom?: string | null, dateTo?: string | null, storeId?: number | null, page?: number, perPage?: number }} filters
 * @returns {Promise<{ count: number, page: number, per_page: number, items: unknown[] }>}
 */
export async function listOrderChangeNotes(filters = {}, options = {}) {
  const params = { page: filters.page ?? 1, per_page: filters.perPage ?? 25 }
  if (filters.dateFrom) params.date_from = filters.dateFrom
  if (filters.dateTo) params.date_to = filters.dateTo
  if (filters.storeId != null) params.store_id = filters.storeId
  const { data } = await apiClient.get('/api/order-change-notes', { params, signal: options.signal })
  return {
    count: Number(data?.count ?? 0),
    page: Number(data?.page ?? params.page),
    per_page: Number(data?.per_page ?? params.per_page),
    items: Array.isArray(data?.items) ? data.items : [],
  }
}

/**
 * GET /api/order-change-notes/stores — the stores whose orders have notes.
 * @returns {Promise<{ id: number, name: string }[]>}
 */
export async function getOrderChangeNoteStores(options = {}) {
  const { data } = await apiClient.get('/api/order-change-notes/stores', { signal: options.signal })
  return Array.isArray(data) ? data : []
}
