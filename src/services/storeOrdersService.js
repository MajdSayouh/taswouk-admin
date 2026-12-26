/** Admin only: the orders placed at one store, each with its date. */
import { apiClient } from './apiClient.js'
import { mapStoreOrdersPage } from '../utils/storeOrders.js'

/**
 * GET /api/top-stores/{kind}/{id}/orders
 * @param {'store' | 'external_shop'} kind
 * @param {number | string} id
 * @param {{ date_from?: string; date_to?: string; page?: number; page_size?: number }} params
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function getStoreOrders(kind, id, params, options = {}) {
  const { data } = await apiClient.get(`/api/top-stores/${kind}/${id}/orders`, {
    params,
    signal: options.signal,
  })
  return mapStoreOrdersPage(data)
}
