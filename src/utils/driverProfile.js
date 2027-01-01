/**
 * «صفحة عامل التوصيل» — pure helpers behind a driver's page and the links to it.
 */
import { mapDeliveryRating } from './deliveryRating.js'
import { parseInstant } from './deliveryTime.js'
import { documentsStatus } from './driverDocuments.js'
import { rowMatchesSearch } from './tableFilters.js'

/**
 * The driver's page, or null when the id names no account.
 * @param {unknown} id
 */
export function driverPath(id) {
  const n = Number(id)
  return id !== '' && Number.isSafeInteger(n) && n > 0 ? `/drivers/${n}` : null
}

/** @param {any} raw */
export function mapDriverProfile(raw) {
  return {
    id: raw?.id,
    name: String(raw?.name ?? '').trim(),
    firstName: raw?.first_name ?? '',
    lastName: raw?.last_name ?? '',
    residence: raw?.residence ?? '',
    phone: raw?.phone ?? '',
    email: raw?.email ?? '',
    governorate: raw?.governorate ?? '',
    vehicleType: raw?.vehicle_type ?? '',
    licenseNumber: raw?.license_number ?? '',
    vehicleNumber: raw?.vehicle_number ?? '',
    documentsStatus: documentsStatus(raw?.documents_status),
    // Pickup to door, in minutes; null under five recent deliveries.
    avgDeliveryMinutes: raw?.avg_delivery_minutes != null ? Number(raw.avg_delivery_minutes) : null,
    // How many deliveries were that fast since the account was created, each count within the next.
    // Null from a server that does not count them yet.
    speed: raw?.speed
      ? {
          timed: Number(raw.speed.timed_count ?? 0),
          within2: Number(raw.speed.within_2_minutes ?? 0),
          within3: Number(raw.speed.within_3_minutes ?? 0),
          under15: Number(raw.speed.under_15_minutes ?? 0),
        }
      : null,
    isActive: Boolean(raw?.is_active),
    isAvailable: Boolean(raw?.is_available),
    isVerified: Boolean(raw?.is_verified),
    isDeleted: Boolean(raw?.is_deleted),
    joinedAt: raw?.joined_at ?? null,
    lastSeenAt: raw?.last_seen_at ?? null,
    deliveredCount: Number(raw?.delivered_count ?? 0),
    deliveredAmount: Number(raw?.delivered_amount ?? 0),
    firstDeliveryAt: raw?.first_delivery_at ?? null,
    lastDeliveryAt: raw?.last_delivery_at ?? null,
    // «تقييم التوصيل»: null average until a customer rates; the ratings come without their names.
    ratingAverage: raw?.rating_average != null ? Number(raw.rating_average) : null,
    ratingCount: Number(raw?.rating_count ?? 0),
    recentRatings: (raw?.recent_ratings ?? []).map((r) => ({
      key: String(r.id),
      id: r.order_id,
      orderType: String(r.order_type),
      number: r.number ?? `#${r.order_id}`,
      ratedAt: r.created_at ?? null,
      ...(mapDeliveryRating(r) ?? { rating: 0, comment: '' }),
    })),
    orders: (raw?.orders ?? []).map((o) => ({
      // Store and mall order ids are separate sequences.
      key: `${o.order_type}:${o.id}`,
      id: o.id,
      orderType: String(o.order_type),
      number: o.number ?? `#${o.id}`,
      // Everything here was delivered; the shared cells read a status.
      status: 'delivered',
      total: Number(o.total ?? 0),
      stores: Array.isArray(o.stores) ? o.stores : [],
      isExternal: Boolean(o.is_external),
      customerId: o.customer_id ?? null,
      customerName: o.customer_name ?? '',
      address: o.address_text ?? '',
      createdAt: o.created_at ?? null,
      deliveredAt: o.delivered_at ?? null,
    })),
  }
}

/** @typedef {ReturnType<typeof mapDriverProfile>['orders'][number]} DriverDelivery */

/**
 * The deliveries matching the search box and delivered within the period (both ends included).
 * One with no recorded delivery time belongs to no period.
 * @param {DriverDelivery[]} orders
 * @param {{ search?: string; from?: Date | null; to?: Date | null }} [filter]
 */
export function filterDeliveries(orders, { search = '', from = null, to = null } = {}) {
  return orders.filter((o) => {
    if (from || to) {
      const at = parseInstant(o.deliveredAt)
      if (!at || (from && at < from) || (to && at > to)) return false
    }
    return rowMatchesSearch(search, o.number, o.customerName, o.address, ...o.stores)
  })
}

/** @param {DriverDelivery[]} orders */
export function deliveriesTotal(orders) {
  return orders.reduce((sum, o) => sum + o.total, 0)
}

/**
 * Deliveries since the first of the month `now` is in.
 * @param {DriverDelivery[]} orders
 * @param {Date} [now]
 */
export function deliveredThisMonth(orders, now = new Date()) {
  return filterDeliveries(orders, { from: new Date(now.getFullYear(), now.getMonth(), 1) }).length
}
