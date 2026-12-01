/** Admin only: stores ranked by how many orders they were placed. */
import { apiClient } from './apiClient.js'
import { mapTopStore } from '../utils/topStores.js'

/**
 * GET /api/top-stores
 * @param {{ date_from?: string; date_to?: string; limit?: number }} params
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function getTopStores(params, options = {}) {
  const { data } = await apiClient.get('/api/top-stores', { params, signal: options.signal })
  return {
    storesCount: Number(data?.stores_count ?? 0),
    ordersCount: Number(data?.orders_count ?? 0),
    items: (Array.isArray(data?.items) ? data.items : []).map(mapTopStore),
  }
}
