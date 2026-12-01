import { fetchAllPages } from './fetchAllPages.js'

function rowsFromResponse(data) {
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.results)) return data.results
  if (Array.isArray(data?.items)) return data.items
  return []
}

/** The sellers body is a flat array, so the full count travels in `X-Total-Count`. */
function totalFromHeaders(headers) {
  const raw = headers?.['x-total-count']
  if (raw == null || raw === '') return null
  const total = Number(raw)
  return Number.isInteger(total) && total >= 0 ? total : null
}

/**
 * Every seller, not just the first page: the backend answers with 100 rows per request.
 *
 * @param {(params: Record<string, number> | undefined) => Promise<{ data: unknown, headers?: Record<string, unknown> }>} get
 *   Requests one page (axios response shape).
 * @returns {Promise<unknown[]>}
 */
export function fetchAllSellers(get) {
  return fetchAllPages(
    async (params) => {
      const { data, headers } = await get(params)
      return { items: rowsFromResponse(data), total: totalFromHeaders(headers) }
    },
    (row) => (row?.id != null ? String(row.id) : null),
  )
}
