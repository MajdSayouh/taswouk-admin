/**
 * Admin: the merchants registry («التجار») — every merchant, on Taswouk or a prospect.
 * The data lives in mj-demo; Taswouk's backend proxies it under /api/merchants/ (ADMIN only) and
 * adds the API key and the acting admin's name itself, so nothing here is secret.
 *
 * Errors keep the body on `ApiError.data` (`{ error, code, fields?, duplicates?, detail? }`): the
 * page reads `code` (not_configured / upstream_* / duplicate_phone / invalid) to decide what to show,
 * so the global 5xx toast is skipped here.
 */
import { ApiError, apiClient } from './apiClient.js'
import { buildMerchantListParams, filenameFromDisposition } from '../utils/merchants.js'

const BASE = '/api/merchants'
/** The proxy waits up to 60 s on mj-demo for files; leave room on top. */
const FILE_TIMEOUT_MS = 90_000

const quiet = { skipGlobalErrorMessage: true }

/** GET /api/merchants/meta — choices with Arabic labels, cities, responsibles, upload limits. */
export async function getMerchantMeta(options = {}) {
  const { data } = await apiClient.get(`${BASE}/meta`, { ...quiet, signal: options.signal })
  return data
}

/**
 * GET /api/merchants/ — newest-updated first.
 * @param {{ q?: string, status?: string, store_type?: string, city?: string, responsible?: string, page?: number, page_size?: number }} filters
 */
export async function getMerchants(filters, options = {}) {
  const { data } = await apiClient.get(`${BASE}/`, {
    ...quiet,
    params: buildMerchantListParams(filters),
    signal: options.signal,
  })
  return {
    count: Number(data?.count ?? 0),
    page: Number(data?.page ?? 1),
    pageSize: Number(data?.page_size ?? 25),
    pages: Number(data?.pages ?? 1),
    statusCounts: data?.status_counts ?? {},
    items: Array.isArray(data?.results) ? data.results : [],
  }
}

/** GET /api/merchants/{id} — the merchant with its documents and events. */
export async function getMerchant(id, options = {}) {
  const { data } = await apiClient.get(`${BASE}/${id}`, { ...quiet, signal: options.signal })
  return data
}

/**
 * POST /api/merchants/ — 409 `duplicate_phone` unless `confirm_duplicate_phone: true`.
 * @param {Record<string, any>} payload
 */
export async function createMerchant(payload) {
  const { data } = await apiClient.post(`${BASE}/`, payload, quiet)
  return data
}

/**
 * PATCH /api/merchants/{id} — any subset of the fields, plus `status_note` / `confirm_duplicate_phone`.
 * @param {number | string} id
 * @param {Record<string, any>} payload
 */
export async function updateMerchant(id, payload) {
  const { data } = await apiClient.patch(`${BASE}/${id}`, payload, quiet)
  return data
}

/**
 * POST /api/merchants/{id}/contacts — `{ note, date? }`; answers the merchant detail.
 * @param {number | string} id
 * @param {{ note: string, date?: string | null, status?: string }} payload
 */
export async function addMerchantContact(id, payload) {
  const body = { note: payload.note }
  if (payload.date) body.date = payload.date
  if (payload.status) body.status = payload.status
  const { data } = await apiClient.post(`${BASE}/${id}/contacts`, body, quiet)
  return data
}

/** GET /api/merchants/{id}/documents */
export async function getMerchantDocuments(id, options = {}) {
  const { data } = await apiClient.get(`${BASE}/${id}/documents`, { ...quiet, signal: options.signal })
  return Array.isArray(data?.results) ? data.results : []
}

/**
 * POST /api/merchants/{id}/documents — multipart `file`, `kind`, `title`.
 * @param {number | string} id
 * @param {{ file: File | Blob, kind: string, title?: string }} payload
 */
export async function uploadMerchantDocument(id, { file, kind, title }) {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('kind', kind)
  if (title) fd.append('title', title)
  const { data } = await apiClient.post(`${BASE}/${id}/documents`, fd, {
    ...quiet,
    timeout: FILE_TIMEOUT_MS,
    // Let the browser set the multipart boundary.
    transformRequest: [
      (body, headers) => {
        if (body instanceof FormData) delete headers['Content-Type']
        return body
      },
    ],
  })
  return data
}

/** An error answer read as a blob still holds JSON: turn it back into a normal ApiError. */
async function rethrowBlobError(error) {
  const body = error?.data
  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    let parsed = null
    try {
      parsed = JSON.parse(await body.text())
    } catch {
      /* not JSON */
    }
    const msg = parsed?.error || parsed?.detail || error.message
    throw new ApiError(msg, { status: error.status, data: parsed ?? undefined })
  }
  throw error
}

/**
 * GET /api/merchants/{id}/documents/{doc_id}/file and save it (a plain link would not carry the
 * auth header).
 * @param {number | string} id
 * @param {{ id: number | string, file_name?: string }} doc
 */
export async function downloadMerchantDocument(id, doc) {
  let response
  try {
    response = await apiClient.get(`${BASE}/${id}/documents/${doc.id}/file`, {
      ...quiet,
      responseType: 'blob',
      timeout: FILE_TIMEOUT_MS,
    })
  } catch (error) {
    await rethrowBlobError(error)
  }
  const blob = response.data
  const filename =
    filenameFromDisposition(response.headers?.['content-disposition']) || doc.file_name || `document-${doc.id}`
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
