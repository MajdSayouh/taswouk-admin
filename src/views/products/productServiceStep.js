// «اختار القسم أول» on the add-product page (owner, 2026-12-17): which section the page is on, the
// cards its first step offers, and the store a section's form starts on. Pure, for node --test.
import {
  OTHER_STORES_SERVICE,
  PRODUCT_SERVICES,
  countStoresByService,
  productServiceByKey,
  storeServiceKey,
  storesForService,
} from '../../constants/services.js'
import { readLastProductStore, readLastServiceStore } from './productFormSections.js'

/**
 * @typedef {{ id?: string | number, storeType?: string | null }} StoreLike
 */

/**
 * The section the page shows, from the link and the stores (`storesListQuery` models).
 * `service: null` means the first step, the section cards.
 *
 * - A store named in the link (`?storeId=`, its edit page's «+ إضافة منتج»): that store, locked,
 *   in its own section whatever `?service=` says. Ignored until the store is listed.
 * - A seller whose stores are all in one section (a single store included) skips the step.
 * - Otherwise `?service=` if it names a section (or `global`) with at least one listed store.
 *
 * @param {{
 *   requestedService?: string | null
 *   requestedStoreId?: string | null
 *   stores: StoreLike[]
 *   isSeller: boolean
 * }} input
 * @returns {{ service: string | null, lockedStoreId: string | null, canChange: boolean }}
 */
export function resolveCreateService({ requestedService, requestedStoreId, stores, isSeller }) {
  const list = Array.isArray(stores) ? stores : []
  if (requestedStoreId != null && String(requestedStoreId).trim() !== '') {
    const store = list.find((s) => String(s?.id) === String(requestedStoreId).trim())
    if (store) {
      return { service: storeServiceKey(store.storeType), lockedStoreId: String(store.id), canChange: false }
    }
  }
  const listedKeys = new Set(list.map((s) => storeServiceKey(s?.storeType)))
  if (isSeller && listedKeys.size === 1) {
    return { service: [...listedKeys][0], lockedStoreId: null, canChange: false }
  }
  // A section with no store to add to (the market before its stores exist, a seller's other
  // sections) is the step's disabled card or no card at all: the link opens the step instead.
  let service = productServiceByKey(requestedService)?.key ?? null
  if (service && !listedKeys.has(service)) service = null
  return { service, lockedStoreId: null, canChange: service != null }
}

/**
 * The step's cards: the four sections, each with its store count. An admin sees all four (one
 * with no store is shown disabled); a seller only the sections they have stores in. `otherCount`
 * is the stores outside the four, reached by the link under the cards.
 *
 * @param {StoreLike[]} stores
 * @param {{ isSeller: boolean }} options
 */
export function serviceCards(stores, { isSeller }) {
  const counts = countStoresByService(stores)
  return {
    cards: PRODUCT_SERVICES.filter((service) => !isSeller || counts[service.key] > 0).map((service) => ({
      service,
      storeCount: counts[service.key],
    })),
    otherCount: counts[OTHER_STORES_SERVICE.key],
  }
}

/**
 * The store a section's form starts on: the locked one; the section's only store; else the
 * store the section's last product went to; else, from before sections had their own, the one
 * store every new product remembered, if it belongs to this section. Null: the user picks.
 *
 * @param {{
 *   service: string
 *   stores: StoreLike[]
 *   lockedStoreId?: string | null
 *   storage?: Storage | null
 * }} input
 * @returns {string | null}
 */
export function initialStoreForService({ service, stores, lockedStoreId = null, storage }) {
  if (lockedStoreId) return lockedStoreId
  const sectionStores = storesForService(stores, service)
  if (sectionStores.length === 1 && sectionStores[0]?.id != null) return String(sectionStores[0].id)
  const listed = (id) => id != null && sectionStores.some((s) => String(s?.id) === id)
  // `storage` left out (undefined) means each reader's default, the browser's localStorage.
  const last = readLastServiceStore(service, storage)
  if (listed(last)) return last
  const legacy = readLastProductStore(storage)
  if (listed(legacy)) return legacy
  return null
}

/**
 * Leaving a section keeps the product's name, price, description, images, video and variants,
 * and empties what belongs to the section: the store and the categories (owner, 2026-12-17).
 * @template {object} F
 * @param {F} form
 * @returns {F}
 */
export function formWithoutSection(form) {
  return {
    ...form,
    storeId: '',
    categoryId: '',
    category: '',
    subCategoryId: '',
    subCategory: '',
    extraCategoryIds: [],
  }
}
