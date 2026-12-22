/**
 * «تفاصيل العميل» — pure helpers behind the customer page and the links to it.
 */
import { ORDER_STATUS_KEYS } from './topStores.js'

/**
 * The customer's page, or null when the id names no account (demo rows, or a list the backend
 * does not send the id in).
 * @param {unknown} id
 */
export function customerPath(id) {
  const n = Number(id)
  return id !== '' && Number.isSafeInteger(n) && n > 0 ? `/users/customers/${n}` : null
}

/**
 * Executed («منفذ») is delivered; cancelled is neither it nor on its way.
 * @param {string} status
 * @returns {'delivered' | 'open' | 'cancelled'}
 */
export function orderBucket(status) {
  if (status === 'delivered' || status === 'cancelled') return status
  return 'open'
}

/** @param {any} raw */
export function mapCustomerProfile(raw) {
  const total = Number(raw?.orders_count ?? 0)
  const byStatus = new Map((raw?.statuses ?? []).map((s) => [s.status, s]))
  return {
    id: raw?.id,
    name: String(raw?.name ?? '').trim(),
    phone: raw?.phone ?? '',
    email: raw?.email ?? '',
    governorate: raw?.governorate ?? '',
    role: String(raw?.role ?? ''),
    isActive: Boolean(raw?.is_active),
    isVerified: Boolean(raw?.is_verified),
    isDeleted: Boolean(raw?.is_deleted),
    joinedAt: raw?.joined_at ?? null,
    addresses: Array.isArray(raw?.addresses) ? raw.addresses : [],
    ordersCount: total,
    deliveredCount: Number(raw?.delivered_count ?? 0),
    openCount: Number(raw?.open_count ?? 0),
    cancelledCount: Number(raw?.cancelled_count ?? 0),
    deliveredAmount: Number(raw?.delivered_amount ?? 0),
    // «رصيد العميل»: the Taswouk wallet now; its sources are on the wallet page. Null when the
    // backend does not send it yet (mjgrouptech/taswouk-v2.0.0#193 not deployed): never a false 0.
    walletBalance: raw?.wallet_balance == null ? null : Number(raw.wallet_balance),
    firstOrderAt: raw?.first_order_at ?? null,
    lastOrderAt: raw?.last_order_at ?? null,
    statuses: ORDER_STATUS_KEYS.map((status) => {
      const count = Number(byStatus.get(status)?.count ?? 0)
      return {
        status,
        count,
        amount: Number(byStatus.get(status)?.amount ?? 0),
        percent: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
      }
    }),
    stores: (raw?.stores ?? []).map((s) => ({
      key: `${s.kind}:${s.id}`,
      kind: String(s.kind),
      id: s.id,
      name: s.name ?? '',
      storeType: String(s.store_type ?? ''),
      logo: s.logo ?? null,
      ordersCount: Number(s.orders_count ?? 0),
      deliveredCount: Number(s.delivered_count ?? 0),
      openCount: Number(s.open_count ?? 0),
      cancelledCount: Number(s.cancelled_count ?? 0),
      deliveredAmount: Number(s.delivered_amount ?? 0),
      lastOrderAt: s.last_order_at ?? null,
    })),
    orders: (raw?.orders ?? []).map((o) => ({
      // Store and mall order ids are separate sequences.
      key: `${o.order_type}:${o.id}`,
      id: o.id,
      orderType: String(o.order_type),
      number: o.number ?? `#${o.id}`,
      status: String(o.status ?? ''),
      bucket: orderBucket(String(o.status ?? '')),
      // The order's value, however it was paid. The orders list's `total` is only the cash.
      total: Number(o.total ?? 0),
      // What the driver collects, when it is another figure (as orderListAmounts' `cash`). The
      // server sends null for a cancelled order and for one priced by its purchase batch.
      cash: o.cash_due == null || Number(o.cash_due) === Number(o.total) ? null : Number(o.cash_due),
      stores: Array.isArray(o.stores) ? o.stores : [],
      isExternal: Boolean(o.is_external),
      createdAt: o.created_at ?? null,
      deliveredAt: o.delivered_at ?? null,
    })),
  }
}
