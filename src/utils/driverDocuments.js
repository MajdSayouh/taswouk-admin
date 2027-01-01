/**
 * «أوراق الآلية» — pure helpers behind the papers a driver uploads and the admin reviews
 * (GET /api/delivery/drivers/{id}/documents).
 */

/** @typedef {'none' | 'pending' | 'rejected' | 'approved'} DocumentsStatus */

/** What waits for the admin comes first, then what waits for the driver. */
export const DOCUMENTS_STATUSES = /** @type {DocumentsStatus[]} */ ([
  'pending',
  'rejected',
  'approved',
  'none',
])

export const DOCUMENT_STATUS_COLORS = { pending: 'orange', rejected: 'red', approved: 'green' }

export const DOCUMENT_TYPES = ['vehicle_registration', 'driving_license', 'insurance', 'other']

/**
 * An older server sends no status: the driver reads as having uploaded nothing.
 * @param {unknown} value
 * @returns {DocumentsStatus}
 */
export function documentsStatus(value) {
  const found = DOCUMENTS_STATUSES.find((s) => s === value)
  return found ?? 'none'
}

/**
 * For the drivers list: papers awaiting review first.
 * @param {unknown} a
 * @param {unknown} b
 */
export function compareDocumentsStatus(a, b) {
  return (
    DOCUMENTS_STATUSES.indexOf(documentsStatus(a)) - DOCUMENTS_STATUSES.indexOf(documentsStatus(b))
  )
}

/** @param {any} raw */
export function mapDriverDocument(raw) {
  return {
    id: raw?.id,
    // The locale key; a type added on the server later reads as «other».
    type: DOCUMENT_TYPES.includes(raw?.type) ? raw.type : 'other',
    status: documentsStatus(raw?.status),
    rejectionReason: String(raw?.rejection_reason ?? '').trim(),
    uploadedAt: raw?.uploaded_at ?? null,
    reviewedAt: raw?.reviewed_at ?? null,
  }
}
