import { hasStoreLocation } from '../utils/storeLocation.js'
import { parseProductCount } from '../utils/storeProductCounts.js'

/**
 * @typedef {Object} StoreRow
 * @property {string} id
 * @property {string} ownerId — seller user id (`seller_id` from API)
 * @property {string} name
 * @property {string} [ownerEmail] — `seller_email` from API
 * @property {string} [phone]
 * @property {string} [servicePhone] — order service number (restaurants), not the owner's `phone`
 * @property {string} [address]
 * @property {string} [description]
 * @property {string | null} logoUrl
 * @property {number | null} exchangeRate
 * @property {number} contractPercent — «رسم الاشتراك» % (0 = none)
 * @property {'customer' | 'merchant'} feeMode — who pays it: added to the customer's price, or
 *   deducted from what the merchant is owed
 * @property {boolean} isActive
 * @property {boolean} isBrand
 * @property {string} storeType
 * @property {string} currency
 * @property {string | null} startWorkingAt
 * @property {string | null} endWorkingAt
 * @property {number | null} preparationTime — prep time, or the start of its range
 * @property {number | null} preparationTimeMax — end of the prep-time range; null = a single time
 * @property {boolean} isOpenNow
 * @property {boolean} hasLocation — both coordinates set; without them the store is missing from
 *   «المتاجر القريبة» in the customer app
 * @property {number | null} allProductsCount — every product of the store (`all_products_count`), null if not sent
 * @property {number | null} pinOrder — pinned at the head of the customer lists (1 = first); null = not pinned
 * @property {string | null} pinnedUntil — last day of the pin (YYYY-MM-DD); null = until unpinned
 * @property {boolean} isPinned — the pin applies today (a pin past its last day is kept but lifts nothing)
 * @property {number | null} recentDeliveredOrders — delivered orders in the ranking window (30 days); admin list only
 * @property {number | null} deliveredOrders — every delivered order; admin list only
 * @property {string} [createdAt]
 * @property {string | null} updatedAt — the store's last change (`updated_at`); authenticated routes only
 */

function parseExchangeRate(value) {
  if (value == null || value === '') return null
  const rate = Number(value)
  return Number.isFinite(rate) ? rate : null
}

export function mapStoreFromApi(raw) {
  if (raw == null || typeof raw !== 'object') {
    return {
      id: '',
      ownerId: '',
      name: '—',
      ownerEmail: '',
      phone: '',
      servicePhone: '',
      address: '',
      description: '',
      logoUrl: null,
      exchangeRate: null,
      contractPercent: 0,
      feeMode: 'customer',
      isActive: false,
      isBrand: false,
      storeType: 'global',
      currency: 'SYP',
      startWorkingAt: null,
      endWorkingAt: null,
      preparationTime: null,
      preparationTimeMax: null,
      isOpenNow: true,
      hasLocation: false,
      allProductsCount: null,
      pinOrder: null,
      pinnedUntil: null,
      isPinned: false,
      recentDeliveredOrders: null,
      deliveredOrders: null,
      createdAt: '',
      updatedAt: null,
    }
  }
  const sid = raw.seller_id ?? raw.owner_id
  const sem = raw.seller_email ?? raw.owner_email ?? raw.ownerEmail
  return {
    id: String(raw.id ?? ''),
    ownerId: sid != null ? String(sid) : '',
    name: raw.name ?? '—',
    ownerEmail: sem ?? '',
    phone: raw.phone ?? '',
    servicePhone: raw.service_phone ?? '',
    address: raw.address ?? '',
    description: raw.description ?? '',
    logoUrl: raw.logo ?? null,
    exchangeRate: parseExchangeRate(raw.exchange_rate ?? raw.exchangeRate),
    contractPercent: Number(raw.contract_percent ?? raw.contractPercent ?? 0) || 0,
    feeMode: raw.fee_mode === 'merchant' ? 'merchant' : 'customer',
    isActive: Boolean(raw.is_active),
    isBrand: Boolean(raw.is_brand),
    storeType: raw.store_type ?? 'global',
    currency: String(raw.currency ?? 'SYP').toUpperCase(),
    startWorkingAt: raw.start_working_at ?? null,
    endWorkingAt: raw.end_working_at ?? null,
    preparationTime:
      raw.preparation_time == null || raw.preparation_time === ''
        ? null
        : Number(raw.preparation_time),
    preparationTimeMax:
      raw.preparation_time_max == null || raw.preparation_time_max === ''
        ? null
        : Number(raw.preparation_time_max),
    isOpenNow: raw.is_open_now !== false,
    hasLocation: hasStoreLocation(raw),
    allProductsCount: parseProductCount(raw.all_products_count),
    pinOrder: raw.pin_order == null ? null : Number(raw.pin_order),
    pinnedUntil: raw.pinned_until ?? null,
    isPinned: raw.is_pinned === true,
    recentDeliveredOrders: parseProductCount(raw.recent_delivered_orders),
    deliveredOrders: parseProductCount(raw.delivered_orders),
    createdAt: raw.created_at ?? '',
    updatedAt: raw.updated_at ?? null,
  }
}
