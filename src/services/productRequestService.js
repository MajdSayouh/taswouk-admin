/** «مطالبة بالمنتج» — admin only: products customers searched for, did not find and asked for. */
import { apiClient } from './apiClient.js'
import { buildProductRequestParams, mapProductRequestsPage } from '../utils/productRequests.js'

/**
 * GET /api/product-requests — newest first, with how many are new whatever the filter.
 * @param {{ status?: string, search?: string, page?: number, pageSize?: number }} [filters]
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function listProductRequests(filters = {}, options = {}) {
  const { data } = await apiClient.get('/api/product-requests', {
    params: buildProductRequestParams(filters),
    signal: options.signal,
  })
  return mapProductRequestsPage(data)
}

/**
 * PATCH /api/product-requests/{id}
 * @param {{ id: number, status: 'new' | 'added' | 'dismissed' }} change
 */
export async function setProductRequestStatus({ id, status }) {
  const { data } = await apiClient.patch(`/api/product-requests/${id}`, { status })
  return data
}
