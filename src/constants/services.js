// The sections a product is added to (owner, 2026-12-17: «اختار القسم أول»). One place for each
// section's store type, category section, icon, colors and i18n keys: every page reads it from here.
import {
  BankOutlined,
  CoffeeOutlined,
  GlobalOutlined,
  MedicineBoxOutlined,
  ShopOutlined,
} from '@ant-design/icons'

/**
 * @typedef {{
 *   key: string — the `?service=` value
 *   storeType: string — the `store_type` of its stores
 *   categoryScope: 'store' | 'mall' | 'restaurant' | 'pharmacy' — the category tree it offers
 *   Icon: import('react').ComponentType<{ className?: string, style?: object }>
 *   bg: string — light background
 *   dot: string — the section's own color (dot, icon, border)
 *   i18n: string — `pages` block with name, plural, description
 * }} ProductService
 */

/** The four sections, in the order the step and the tabs show them. Icons match the sidebar. */
/** @type {ProductService[]} */
export const PRODUCT_SERVICES = [
  {
    key: 'syrian',
    storeType: 'syrian',
    categoryScope: 'store',
    Icon: ShopOutlined,
    bg: '#FFF0E4',
    dot: '#F4A261',
    i18n: 'services.syrian',
  },
  {
    key: 'mall',
    storeType: 'mall',
    categoryScope: 'mall',
    Icon: BankOutlined,
    bg: '#EAF5E6',
    dot: '#7CB86A',
    i18n: 'services.mall',
  },
  {
    key: 'restaurant',
    storeType: 'restaurant',
    categoryScope: 'restaurant',
    Icon: CoffeeOutlined,
    bg: '#FFF4DC',
    dot: '#E0A82E',
    i18n: 'services.restaurant',
  },
  {
    key: 'pharmacy',
    storeType: 'pharmacy',
    categoryScope: 'pharmacy',
    Icon: MedicineBoxOutlined,
    bg: '#E3F3F0',
    dot: '#4FB3A6',
    i18n: 'services.pharmacy',
  },
]

/**
 * Not a section: `global` stores, a store with no type (the model reads it as `global`), and any
 * type this panel does not know. No card in the step; a link under the cards reaches them
 * (owner, 2026-12-17), so a product can still be added to them. Neutral slate colors.
 * @type {ProductService}
 */
export const OTHER_STORES_SERVICE = {
  key: 'global',
  storeType: 'global',
  categoryScope: 'store',
  Icon: GlobalOutlined,
  bg: '#F1F5F9',
  dot: '#94A3B8',
  i18n: 'services.global',
}

const BY_KEY = new Map([...PRODUCT_SERVICES, OTHER_STORES_SERVICE].map((s) => [s.key, s]))
const BY_STORE_TYPE = new Map(PRODUCT_SERVICES.map((s) => [s.storeType, s.key]))

/**
 * The section of a store type, or null for `global`, no type and unknown types.
 * @param {string | null | undefined} storeType
 * @returns {string | null}
 */
export function serviceForStoreType(storeType) {
  return BY_STORE_TYPE.get(String(storeType ?? '').trim()) ?? null
}

/**
 * Where a store is listed: its section, or `global` for every store outside the four.
 * @param {string | null | undefined} storeType
 * @returns {string}
 */
export function storeServiceKey(storeType) {
  return serviceForStoreType(storeType) ?? OTHER_STORES_SERVICE.key
}

/**
 * A `?service=` value read from the URL: one of the four sections or `global`, else null.
 * @param {unknown} key
 * @returns {ProductService | null}
 */
export function productServiceByKey(key) {
  return BY_KEY.get(String(key ?? '').trim()) ?? null
}

/**
 * The stores listed under a section (`storesListQuery` models, type field `storeType`).
 * @template {{ storeType?: string | null }} T
 * @param {T[] | null | undefined} stores
 * @param {string | null | undefined} serviceKey
 * @returns {T[]}
 */
export function storesForService(stores, serviceKey) {
  const list = Array.isArray(stores) ? stores : []
  if (!serviceKey) return list
  return list.filter((store) => storeServiceKey(store?.storeType) === serviceKey)
}

/**
 * How many stores each section (and `global`) holds.
 * @param {{ storeType?: string | null }[] | null | undefined} stores
 * @returns {Record<string, number>}
 */
export function countStoresByService(stores) {
  /** @type {Record<string, number>} */
  const counts = Object.fromEntries([...PRODUCT_SERVICES, OTHER_STORES_SERVICE].map((s) => [s.key, 0]))
  for (const store of Array.isArray(stores) ? stores : []) {
    const key = storeServiceKey(store?.storeType)
    counts[key] += 1
  }
  return counts
}

/**
 * The products list on a section's tab (`?service=`), and optionally one of its stores. The list
 * has a tab for each of the four sections only: any other key opens «الكل».
 * @param {{ service?: string | null, storeId?: string | number | null }} [options]
 */
export function productsListPath({ service, storeId } = {}) {
  const params = new URLSearchParams()
  if (PRODUCT_SERVICES.some((s) => s.key === service)) params.set('service', String(service))
  if (storeId != null && String(storeId) !== '') params.set('store_id', String(storeId))
  const query = params.toString()
  return query ? `/products?${query}` : '/products'
}

/**
 * A store's two ways into its products, from its own page and the stores lists: its products on its
 * section's tab (a store outside the four: «الكل», filtered on it), and the add page locked on it
 * (owner, 2026-12-17). `storeType` is the saved one, as the stores list knows it.
 * @param {{ storeType?: string | null, storeId: string | number }} store
 * @returns {{ list: string, create: string }}
 */
export function storeProductPaths({ storeType, storeId }) {
  return {
    list: productsListPath({ service: serviceForStoreType(storeType), storeId }),
    create: productCreatePath({ service: storeServiceKey(storeType), storeId }),
  }
}

/**
 * The add-product page for a section, and optionally one store of it (locked in the form).
 * @param {{ service?: string | null, storeId?: string | number | null }} [options]
 */
export function productCreatePath({ service, storeId } = {}) {
  const params = new URLSearchParams()
  if (service) params.set('service', String(service))
  if (storeId != null && String(storeId) !== '') params.set('storeId', String(storeId))
  const query = params.toString()
  return query ? `/products/create?${query}` : '/products/create'
}
