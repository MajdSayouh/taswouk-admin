/**
 * «العملاء النشطون» — who bought at least once in the last N days. Pure helpers behind the page:
 * its filters live in the URL, so a filtered list survives a refresh and can be sent as a link.
 */

export const ACTIVE_DAYS = [7, 14, 30, 60, 90, 180, 365]
export const ACTIVE_SORTS = ['last_order', 'orders', 'amount', 'first_order']
export const ACTIVE_PAGE_SIZE = 20

const DEFAULTS = {
  days: 30,
  deliveredOnly: false,
  search: '',
  governorate: '',
  minOrders: 1,
  sort: 'last_order',
  page: 1,
}

/** @param {string | null} value @param {number} fallback @param {number} min @param {number} max */
function intIn(value, fallback, min, max) {
  const n = Number(value)
  return value !== null && value !== '' && Number.isInteger(n) && n >= min && n <= max ? n : fallback
}

/**
 * The page's filters, read from its query string. Anything out of range falls back to the default.
 * @param {URLSearchParams} params
 */
export function readActiveFilters(params) {
  const sort = params.get('sort') ?? ''
  return {
    days: intIn(params.get('days'), DEFAULTS.days, 1, 365),
    deliveredOnly: params.get('delivered') === '1',
    search: (params.get('q') ?? '').slice(0, 100),
    governorate: (params.get('gov') ?? '').slice(0, 50),
    minOrders: intIn(params.get('min'), DEFAULTS.minOrders, 1, 1000),
    sort: ACTIVE_SORTS.includes(sort) ? sort : DEFAULTS.sort,
    page: intIn(params.get('page'), DEFAULTS.page, 1, 1_000_000),
  }
}

/**
 * The query string for `filters`, defaults left out so the bare page URL stays bare.
 * @param {ReturnType<typeof readActiveFilters>} filters
 */
export function writeActiveFilters(filters) {
  const out = new URLSearchParams()
  if (filters.days !== DEFAULTS.days) out.set('days', String(filters.days))
  if (filters.deliveredOnly) out.set('delivered', '1')
  if (filters.search.trim()) out.set('q', filters.search)
  if (filters.governorate) out.set('gov', filters.governorate)
  if (filters.minOrders !== DEFAULTS.minOrders) out.set('min', String(filters.minOrders))
  if (filters.sort !== DEFAULTS.sort) out.set('sort', filters.sort)
  if (filters.page !== DEFAULTS.page) out.set('page', String(filters.page))
  return out
}

/** True when anything other than the window and the order narrows the list. */
export function hasNarrowingFilters(filters) {
  return Boolean(
    filters.deliveredOnly || filters.search.trim() || filters.governorate || filters.minOrders > 1,
  )
}

/**
 * GET /api/customers/active params for `filters`.
 * @param {ReturnType<typeof readActiveFilters>} filters
 */
export function activeCustomersParams(filters) {
  return {
    days: filters.days,
    delivered_only: filters.deliveredOnly,
    search: filters.search.trim(),
    governorate: filters.governorate,
    min_orders: filters.minOrders,
    sort: filters.sort,
    page: filters.page,
    page_size: ACTIVE_PAGE_SIZE,
  }
}

/** @param {any} raw */
export function mapActiveCustomers(raw) {
  return {
    days: Number(raw?.days ?? DEFAULTS.days),
    since: raw?.since ?? null,
    total: Number(raw?.total ?? 0),
    activeCount: Number(raw?.active_count ?? 0),
    ordersCount: Number(raw?.orders_count ?? 0),
    amount: Number(raw?.amount ?? 0),
    governorates: Array.isArray(raw?.governorates) ? raw.governorates : [],
    page: Number(raw?.page ?? 1),
    pageSize: Number(raw?.page_size ?? ACTIVE_PAGE_SIZE),
    items: (Array.isArray(raw?.items) ? raw.items : []).map((c) => ({
      id: c.id,
      name: String(c.name ?? '').trim(),
      phone: c.phone ?? '',
      email: c.email ?? '',
      governorate: c.governorate ?? '',
      role: String(c.role ?? ''),
      isActive: Boolean(c.is_active),
      isDeleted: Boolean(c.is_deleted),
      joinedAt: c.joined_at ?? null,
      ordersCount: Number(c.orders_count ?? 0),
      deliveredCount: Number(c.delivered_count ?? 0),
      amount: Number(c.amount ?? 0),
      firstOrderAt: c.first_order_at ?? null,
      lastOrderAt: c.last_order_at ?? null,
    })),
  }
}
