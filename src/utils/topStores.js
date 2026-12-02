/**
 * «المتاجر الأكثر طلباً» — pure helpers behind the dashboard section.
 */
import { storeSection } from '../views/stores/storeSections.js'

export const ORDER_STATUS_KEYS = [
  'pending',
  'confirmed',
  'preparing',
  'out_for_delivery',
  'delivered',
  'cancelled',
]

/** Same colours as the status column of the orders list. */
export const ORDER_STATUS_COLORS = {
  pending: 'gold',
  confirmed: 'blue',
  preparing: 'geekblue',
  out_for_delivery: 'cyan',
  delivered: 'green',
  cancelled: 'red',
}

/** Days back from today, today included; `null` = since the first order. */
export const TOP_STORES_PERIODS = { all: null, today: 1, week: 7, month: 30 }

/**
 * @param {Date} date
 * @returns {string} YYYY-MM-DD, local
 */
function isoDay(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/**
 * Query params of a period.
 * @param {keyof typeof TOP_STORES_PERIODS} period
 * @param {Date} [now]
 */
export function topStoresPeriodParams(period, now = new Date()) {
  const days = TOP_STORES_PERIODS[period]
  if (!days) return {}
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1))
  return { date_from: isoDay(from), date_to: isoDay(now) }
}

/**
 * The page that manages the store, or null when there is none.
 * @param {{ kind: string; id: number; storeType: string }} store
 */
export function topStoreEditPath(store) {
  if (store.kind === 'external_shop') return `/external-shops/${store.id}/edit`
  if (store.kind === 'moll') return `/malls/${store.id}/edit`
  if (store.kind === 'store') return `${storeSection(store.storeType).path}/${store.id}/edit`
  return null
}

/** @param {unknown} value */
function optionalNumber(value) {
  return value == null || value === '' ? null : Number(value)
}

/**
 * Every status has a row, the ones the store has no order in included.
 * @param {any} raw
 */
export function mapTopStore(raw) {
  const byStatus = new Map((raw?.statuses ?? []).map((s) => [s.status, s]))
  const total = Number(raw?.orders_count ?? 0)
  const statuses = ORDER_STATUS_KEYS.map((status) => {
    const count = Number(byStatus.get(status)?.count ?? 0)
    return {
      status,
      count,
      amount: Number(byStatus.get(status)?.amount ?? 0),
      percent: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
    }
  })
  return {
    key: `${raw?.kind}:${raw?.id}`,
    rank: Number(raw?.rank ?? 0),
    kind: String(raw?.kind ?? 'store'),
    id: raw?.id,
    name: raw?.name || `#${raw?.id}`,
    storeType: String(raw?.store_type ?? ''),
    logo: raw?.logo ?? null,
    isActive: Boolean(raw?.is_active),
    isVerified: Boolean(raw?.is_verified),
    phone: raw?.phone ?? '',
    servicePhone: raw?.service_phone ?? '',
    governorate: raw?.governorate ?? '',
    address: raw?.address ?? '',
    ownerName: raw?.owner_name ?? '',
    ownerPhone: raw?.owner_phone ?? '',
    contractPercent: optionalNumber(raw?.contract_percent),
    feeMode: raw?.fee_mode === 'merchant' ? 'merchant' : 'customer',
    rate: optionalNumber(raw?.rate),
    productsCount: optionalNumber(raw?.products_count),
    joinedAt: raw?.joined_at ?? null,
    ordersCount: total,
    customersCount: Number(raw?.customers_count ?? 0),
    unpricedOrders: Number(raw?.unpriced_orders ?? 0),
    avgDeliveryMinutes: optionalNumber(raw?.avg_delivery_minutes),
    firstOrderAt: raw?.first_order_at ?? null,
    lastOrderAt: raw?.last_order_at ?? null,
    statuses,
    deliveredAmount: statuses.find((s) => s.status === 'delivered').amount,
    totalAmount: statuses.reduce((sum, s) => sum + s.amount, 0),
  }
}
