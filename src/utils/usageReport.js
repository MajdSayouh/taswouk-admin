/**
 * «سلوك المستخدمين» — what people open and press in the app. Pure helpers behind the page; the
 * filters live in the URL. Backend: usage/api.py
 */

export const USAGE_EVENTS = ['screen_view', 'banner_click', 'store_open', 'product_open', 'search']
export const USAGE_DAYS = [1, 7, 30, 90, 365]
export const USAGE_LIMIT = 50
const DEFAULT_DAYS = 30

/** @param {URLSearchParams} params */
export function readUsageFilters(params) {
  const event = params.get('event') ?? ''
  const days = Number(params.get('days'))
  const known = USAGE_EVENTS.includes(event) ? event : USAGE_EVENTS[0]
  return {
    event: known,
    days: USAGE_DAYS.includes(days) ? days : DEFAULT_DAYS,
    governorate: (params.get('gov') ?? '').slice(0, 50),
    // Only a search can find nothing.
    notFoundOnly: known === 'search' && params.get('missed') === '1',
  }
}

/** Defaults are left out, so the bare page URL stays bare. */
export function writeUsageFilters(filters) {
  const out = new URLSearchParams()
  if (filters.event !== USAGE_EVENTS[0]) out.set('event', filters.event)
  if (filters.days !== DEFAULT_DAYS) out.set('days', String(filters.days))
  if (filters.governorate) out.set('gov', filters.governorate)
  if (filters.event === 'search' && filters.notFoundOnly) out.set('missed', '1')
  return out
}

/** GET /api/usage/admin/report params. */
export function usageReportParams(filters) {
  return {
    event: filters.event,
    days: filters.days,
    governorate: filters.governorate,
    limit: USAGE_LIMIT,
    not_found_only: filters.notFoundOnly,
  }
}

/** The dashboard page of a store or a product; null when it has none or was deleted. */
export function usageTargetLink(event, item) {
  if (item.name === null) return null
  if (event === 'store_open') return `/stores/${item.target}/edit`
  if (event === 'product_open') return `/products/${item.target}`
  return null
}

/** @param {any} raw */
export function mapUsageReport(raw) {
  const items = (Array.isArray(raw?.items) ? raw.items : []).map((r) => ({
    target: String(r.target ?? ''),
    // null = deleted since; '' = it has no name (a banner without a description).
    name: r.name ?? null,
    count: Number(r.count ?? 0),
    // null = the period is longer than the single events are kept.
    devices: r.devices ?? null,
    notFound: Number(r.not_found ?? 0),
  }))
  return {
    total: Number(raw?.total ?? 0),
    items,
    top: items.reduce((max, r) => Math.max(max, r.count), 0),
    daily: (Array.isArray(raw?.daily) ? raw.daily : []).map((d) => ({
      day: String(d.day ?? ''),
      // «2026-12-20» → «20/12»
      label: String(d.day ?? '').slice(5).split('-').reverse().join('/'),
      count: Number(d.count ?? 0),
    })),
  }
}
