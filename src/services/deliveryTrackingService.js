/**
 * Delivery tracking — admin-only live driver positions and trip routes.
 * Spec: docs/live-drivers-map.md
 */
import { apiClient } from './apiClient.js'
import { mapDriverDocument } from '../utils/driverDocuments.js'
import { mapDriverProfile } from '../utils/driverProfile.js'

/**
 * GET /api/delivery/drivers/live — every active driver, last position (null if never
 * sent) and the orders assigned to them that are not finished yet.
 * @param {{ onlyLocated?: boolean; signal?: AbortSignal }} [options]
 * @returns {Promise<unknown[]>}
 */
export async function getLiveDrivers(options = {}) {
  const { data } = await apiClient.get('/api/delivery/drivers/live', {
    params: options.onlyLocated ? { only_located: true } : undefined,
    signal: options.signal,
  })
  return Array.isArray(data) ? data : []
}

/**
 * GET /api/delivery/drivers/{driver_id}/profile — a delivery worker's details and every order
 * they delivered, newest first.
 * @param {number | string} driverId
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function getDriverProfile(driverId, options = {}) {
  const { data } = await apiClient.get(
    `/api/delivery/drivers/${encodeURIComponent(driverId)}/profile`,
    { signal: options.signal },
  )
  return mapDriverProfile(data)
}

/**
 * GET /api/delivery/drivers/{driver_id}/documents — the vehicle's papers they uploaded.
 * @param {number | string} driverId
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function getDriverDocuments(driverId, options = {}) {
  const { data } = await apiClient.get(
    `/api/delivery/drivers/${encodeURIComponent(driverId)}/documents`,
    { signal: options.signal },
  )
  return (Array.isArray(data) ? data : []).map(mapDriverDocument)
}

/**
 * GET /api/delivery/documents/{id}/file — a picture or a PDF. Not a public link: it is read
 * with the auth header.
 * @param {number} id
 * @returns {Promise<Blob>}
 */
export async function getDriverDocumentFile(id) {
  const { data } = await apiClient.get(`/api/delivery/documents/${id}/file`, {
    responseType: 'blob',
  })
  return data
}

/**
 * POST /api/delivery/documents/{id}/review
 * @param {{ id: number, status: 'approved' | 'rejected', reason?: string }} review
 */
export async function reviewDriverDocument({ id, status, reason }) {
  const { data } = await apiClient.post(`/api/delivery/documents/${id}/review`, {
    status,
    rejection_reason: reason || null,
  })
  return mapDriverDocument(data)
}

/**
 * GET /api/delivery/assignments/{assignment_id}/route — the road taken with one order,
 * pickup to door; grows while the trip runs. Points oldest first, at most 300.
 * @param {number | string} assignmentId
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function getAssignmentRoute(assignmentId, options = {}) {
  const { data } = await apiClient.get(`/api/delivery/assignments/${assignmentId}/route`, {
    signal: options.signal,
  })
  return data
}
