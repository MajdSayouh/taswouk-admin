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
 * PUT /api/delivery/drivers/{driver_id}/info — what the admin writes for a driver. The phone is
 * not among them: it is what they sign in with.
 * @param {number | string} driverId
 * @param {{ first_name: string, last_name: string, vehicle_type: string, vehicle_number: string, residence: string }} values
 */
export async function updateDriverInfo(driverId, values) {
  const { data } = await apiClient.put(
    `/api/delivery/drivers/${encodeURIComponent(driverId)}/info`,
    values,
  )
  return mapDriverProfile(data)
}

/**
 * POST /api/delivery/drivers/{driver_id}/documents — a paper the admin uploads for the driver; it
 * is accepted at once and replaces the one of its type.
 * @param {number | string} driverId
 * @param {{ type: string, file: File }} paper
 */
export async function uploadDriverDocument(driverId, { type, file }) {
  const fd = new FormData()
  fd.append('type', type)
  fd.append('file', file)
  const { data } = await apiClient.post(
    `/api/delivery/drivers/${encodeURIComponent(driverId)}/documents`,
    fd,
    {
      // Let the browser set the multipart boundary.
      transformRequest: [
        (body, headers) => {
          if (body instanceof FormData) delete headers['Content-Type']
          return body
        },
      ],
    },
  )
  return mapDriverDocument(data)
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
