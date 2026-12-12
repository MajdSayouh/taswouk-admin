/**
 * Orders still «قيد الانتظار» — what the dashboard rings for (admin only).
 */
import { apiClient } from './apiClient.js'

/**
 * GET /api/pending-orders — `{ count, newest_at, latest: [{ number, customer_name, sellers, created_at }] }`
 * @param {{ limit?: number, signal?: AbortSignal }} [options]
 */
export async function getPendingOrders(options = {}) {
  const { data } = await apiClient.get('/api/pending-orders', {
    params: { limit: options.limit ?? 10 },
    signal: options.signal,
  })
  return data
}
