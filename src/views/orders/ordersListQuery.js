// Orders list: status tabs, filters kept in the link (?status=pending&q=…&page=2), the saved page
// size, and which rows just arrived. The list is loaded whole, so all of this runs in the browser.
import { matchesStatusMultiFilter, rowMatchesSearch } from '../../utils/tableFilters.js'
import { cancellationReasons } from '../../utils/cancellationReason.js'
import { orderListAmounts } from '../../utils/orderListAmounts.js'
import { EXTERNAL_STAGES, SHIPPED_STAGE, orderStage } from '../../utils/orderFulfillment.js'

/** What the status tag and the status filter know: the API's statuses, and «تم الشحن». */
export const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'preparing',
  'out_for_delivery',
  SHIPPED_STAGE,
  'delivered',
  'cancelled',
]

/**
 * Tabs above the table; `statuses: null` = every order. Same split as the old count cards, and the
 * external orders on their own (owner, 2026-12-19), narrowed by stage (`stage`, EXTERNAL_STAGES).
 * Only admins have external orders, so only they get that tab.
 */
export const ORDER_TABS = [
  { key: 'all', statuses: null },
  { key: 'pending', statuses: ['pending'] },
  { key: 'in_progress', statuses: ['confirmed', 'preparing', 'out_for_delivery'] },
  { key: 'delivered', statuses: ['delivered'] },
  { key: 'cancelled', statuses: ['cancelled'] },
  { key: 'external', statuses: null, external: true },
]

export const ORDERS_PAGE_SIZES = [10, 20, 50]
export const DEFAULT_ORDERS_PAGE_SIZE = 50
export const ORDERS_PAGE_SIZE_KEY = 'dashboard.orders.pageSize'

/**
 * @typedef {Object} OrdersListFilters
 * @property {string} tab — a key of ORDER_TABS
 * @property {string} stage — the «الطلبات الخارجية» tab: one of EXTERNAL_STAGES, '' = all of them
 * @property {string} q — the one search box
 * @property {string[]} statuses — «فلاتر متقدمة»: exact statuses
 * @property {string} order — «فلاتر متقدمة»: order number contains
 * @property {string} customer — «فلاتر متقدمة»: customer name contains
 * @property {string} total — «فلاتر متقدمة»: amount contains
 * @property {'' | 'none'} driver — «فلاتر متقدمة»: 'none' = only orders with no driver
 * @property {number} page
 */

/** @type {OrdersListFilters} */
export const EMPTY_ORDERS_FILTERS = {
  tab: 'all',
  stage: '',
  q: '',
  statuses: [],
  order: '',
  customer: '',
  total: '',
  driver: '',
  page: 1,
}

const status = (o) => String(o?.status ?? '').toLowerCase()

/**
 * @param {URLSearchParams} params
 * @returns {OrdersListFilters}
 */
export function parseOrdersListParams(params) {
  const get = (key) => String(params.get(key) ?? '').trim()
  const tabParam = get('status').toLowerCase()
  const stage = get('stage').toLowerCase()
  const page = Number.parseInt(get('page'), 10)
  return {
    tab: ORDER_TABS.some((tab) => tab.key === tabParam) ? tabParam : 'all',
    stage: tabParam === 'external' && EXTERNAL_STAGES.includes(stage) ? stage : '',
    // Not trimmed: the box keeps what is being typed, spaces included.
    q: String(params.get('q') ?? ''),
    statuses: [
      ...new Set(
        get('statuses')
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      ),
    ],
    order: get('order'),
    customer: get('customer'),
    total: get('total'),
    driver: get('driver') === 'none' ? 'none' : '',
    page: Number.isInteger(page) && page > 1 ? page : 1,
  }
}

/**
 * The link for these filters; defaults are left out, so a plain list is just `/orders`.
 * @param {Partial<OrdersListFilters>} filters
 * @returns {URLSearchParams}
 */
export function buildOrdersListParams(filters) {
  const f = { ...EMPTY_ORDERS_FILTERS, ...filters }
  const params = new URLSearchParams()
  if (f.tab && f.tab !== 'all') params.set('status', f.tab)
  if (f.tab === 'external' && f.stage) params.set('stage', f.stage)
  if (f.q.trim()) params.set('q', f.q)
  if (f.statuses.length) params.set('statuses', f.statuses.join(','))
  if (f.order.trim()) params.set('order', f.order.trim())
  if (f.customer.trim()) params.set('customer', f.customer.trim())
  if (f.total.trim()) params.set('total', f.total.trim())
  if (f.driver === 'none') params.set('driver', 'none')
  if (f.page > 1) params.set('page', String(f.page))
  return params
}

/** How many «فلاتر متقدمة» are set (for the badge on its button). */
export function countAdvancedFilters(filters) {
  return [filters.statuses.length > 0, filters.order, filters.customer, filters.total, filters.driver].filter(Boolean)
    .length
}

/**
 * Search and «فلاتر متقدمة», not the tab. The search box finds the order number, the customer's
 * name or phone, the amount, and still everything it found before (store, product, status…).
 * @param {Record<string, any>[]} orders
 * @param {OrdersListFilters} filters
 * @param {{ driverIdOf?: (order: Record<string, any>) => string | null }} [ctx] — for «بدون سائق»
 */
export function filterOrders(orders, filters, { driverIdOf = () => null } = {}) {
  const order = filters.order.toLowerCase()
  const customer = filters.customer.toLowerCase()
  return orders.filter((o) => {
    // Either amount the row shows: the order's value, or the cash due on it.
    const amounts = [orderListAmounts(o).value, o.total ?? '']
    if (filters.driver === 'none' && driverIdOf(o)) return false
    if (!matchesStatusMultiFilter(filters.statuses, orderStage(o))) return false
    if (
      !rowMatchesSearch(
        filters.q,
        o.number,
        o.customerName,
        o.customerPhone,
        o.id,
        o.status,
        ...amounts,
        o.orderType,
        o.storeName,
        o.mallName,
        o.orderSourceName,
        o.primaryProductName,
        ...cancellationReasons(o).map(({ reason }) => reason),
      )
    ) {
      return false
    }
    if (order && !String(o.number ?? '').toLowerCase().includes(order)) return false
    if (customer && !String(o.customerName ?? '').toLowerCase().includes(customer)) return false
    if (filters.total && !amounts.some((amount) => String(amount).includes(filters.total))) return false
    return true
  })
}

/**
 * @param {Record<string, any>[]} orders
 * @param {string} tabKey
 * @param {string} [stage] — for the external tab; ignored by the others
 */
export function ordersInTab(orders, tabKey, stage = '') {
  const tab = ORDER_TABS.find((candidate) => candidate.key === tabKey)
  if (tab?.external) return orders.filter((o) => o.isExternal && (!stage || orderStage(o) === stage))
  if (!tab?.statuses) return orders
  return orders.filter((o) => tab.statuses.includes(status(o)))
}

/**
 * @param {Record<string, any>[]} orders — already searched and filtered
 * @returns {Record<string, number>} by tab key
 */
export function countOrdersByTab(orders) {
  return Object.fromEntries(ORDER_TABS.map((tab) => [tab.key, ordersInTab(orders, tab.key).length]))
}

/**
 * The counts on the external tab's stage buttons; '' = every external order. Those in a stage the
 * buttons do not name (new, being prepared, cancelled) are only in ''.
 * @param {Record<string, any>[]} orders — already searched and filtered
 * @returns {Record<string, number>} by stage
 */
export function countExternalByStage(orders) {
  return Object.fromEntries(
    ['', ...EXTERNAL_STAGES].map((stage) => [stage, ordersInTab(orders, 'external', stage).length]),
  )
}

/**
 * Statuses offered by the «فلاتر متقدمة» status filter: the ones present in the data, in pipeline
 * order, or all of them when there is no data yet (as the old filter did). «تم الشحن» is there
 * once there are external orders, or local ones a company may ship (owner, 2026-12-26), before
 * the first is shipped.
 * @param {Record<string, any>[]} orders
 */
export function presentOrderStatuses(orders) {
  const present = new Set(orders.map(orderStage))
  if (orders.some((o) => o.isExternal || o.shipsByCompany)) present.add(SHIPPED_STAGE)
  const found = ORDER_STATUSES.filter((s) => present.has(s))
  return found.length ? found : ORDER_STATUSES
}

/**
 * «بانتظار سائق»: accepted (confirmed) and no driver yet — assigning one moves it to «قيد التحضير».
 * Not an external order on its way here («تم الشحن»), which the status filter does not call confirmed.
 * The dashboard's card counts these; its link opens exactly them (AWAITING_DRIVER_FILTERS).
 * @param {Record<string, any>[]} orders
 * @param {(order: Record<string, any>) => string | null} driverIdOf
 */
export function ordersAwaitingDriver(orders, driverIdOf) {
  return orders.filter((o) => orderStage(o) === 'confirmed' && !driverIdOf(o))
}

/** The orders list filters that show exactly ordersAwaitingDriver(). */
export const AWAITING_DRIVER_FILTERS = Object.freeze({ tab: 'in_progress', statuses: ['confirmed'], driver: 'none' })

/** @param {number} total @param {number} pageSize @param {number} page */
export function clampPage(total, pageSize, page) {
  const maxPage = Math.max(1, Math.ceil(total / pageSize) || 1)
  return Math.min(Math.max(1, page), maxPage)
}

/** @returns {Storage | null} */
function defaultStorage() {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** The page size the admin last picked. @param {Storage | null} [storage] */
export function readOrdersPageSize(storage = defaultStorage()) {
  try {
    const n = Number(storage?.getItem(ORDERS_PAGE_SIZE_KEY))
    return ORDERS_PAGE_SIZES.includes(n) ? n : DEFAULT_ORDERS_PAGE_SIZE
  } catch {
    return DEFAULT_ORDERS_PAGE_SIZE
  }
}

/** @param {number} size @param {Storage | null} [storage] */
export function writeOrdersPageSize(size, storage = defaultStorage()) {
  if (!ORDERS_PAGE_SIZES.includes(size)) return
  try {
    storage?.setItem(ORDERS_PAGE_SIZE_KEY, String(size))
  } catch {
    // Private mode or a full quota: the size just isn't remembered.
  }
}

/**
 * Orders that were not in the previous load — the ones to flash. Nothing on the first load:
 * what is already there when the page opens is not news.
 * @param {Set<string> | null} previousIds
 * @param {Record<string, any>[]} orders
 * @returns {Set<string>}
 */
export function newOrderIds(previousIds, orders) {
  if (!previousIds) return new Set()
  return new Set(orders.map((o) => String(o.id)).filter((id) => !previousIds.has(id)))
}
