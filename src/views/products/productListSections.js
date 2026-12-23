// The section tabs of the products list (owner, 2026-12-17): «الكل» and the four sections, each with
// its product count, tied to `?service=`. Pure, for node --test.
//
// GET /api/products/ filters by one store (`store_id`), not by section, and pages on the server.
// So a section tab lists one of its stores at a time (owner's decision 1(ب), 2026-12-17): its
// stores are offered with their product counts and the table shows the chosen one. When the backend
// adds a section filter (`store_type`), a section tab can list all of it: send that in
// ProductsListPage's list request and drop its «pick a store» state.
import {
  PRODUCT_SERVICES,
  countStoresByService,
  productServiceByKey,
  storeServiceKey,
  storesForService,
} from '../../constants/services.js'
import { sumProductCounts } from '../../utils/storeProductCounts.js'

/** A section with up to this many stores offers them as buttons; past it, a Select with search. */
export const SECTION_STORE_BUTTONS_MAX = 8

/**
 * `is_active` of the list request, from the toolbar's status filter or, when that shows all, the
 * column's. The server filters: the page used to, over the 50 products it had, so «غير النشطة» of a
 * large catalogue looked almost empty.
 * @param {'all' | 'active' | 'inactive'} statusFilter
 * @param {string[] | null} columnStatus
 * @returns {boolean | null} null = both
 */
export function listActiveParam(statusFilter, columnStatus) {
  if (statusFilter === 'active' || statusFilter === 'inactive') return statusFilter === 'active'
  return columnStatus?.length === 1 ? columnStatus[0] === 'active' : null
}

/**
 * How a section tab offers its stores (owner, 2026-12-17).
 * @param {number} storeCount
 * @returns {'buttons' | 'select'}
 */
export function sectionStorePickerKind(storeCount) {
  return storeCount > SECTION_STORE_BUTTONS_MAX ? 'select' : 'buttons'
}

/**
 * @typedef {{ id?: string | number, storeType?: string | null, allProductsCount?: number | null }} StoreLike
 * @typedef {{
 *   key: string — 'all' or a section's key
 *   service: import('../../constants/services.js').ProductService | null — null for «الكل»
 *   productCount: number | null — every product of its stores, inactive ones included; null when
 *     the backend sends no counts
 * }} ProductListTab
 */

/**
 * The list's tabs: «الكل», then the sections. An admin gets all four (the market shows 0 before it
 * has stores); a seller only the sections they have stores in, and no tabs at all when that is
 * fewer than two. Counts are `all_products_count` summed over the tab's stores, as on the home page.
 *
 * @param {StoreLike[] | null | undefined} stores
 * @param {{ isSeller: boolean }} options
 * @returns {ProductListTab[]}
 */
export function productListTabs(stores, { isSeller }) {
  const list = Array.isArray(stores) ? stores : []
  const storeCounts = countStoresByService(list)
  const sections = PRODUCT_SERVICES.filter((service) => !isSeller || storeCounts[service.key] > 0)
  if (isSeller && sections.length < 2) return []
  const anyCount = list.some((store) => typeof store?.allProductsCount === 'number')
  /** @param {StoreLike[]} tabStores */
  const countOf = (tabStores) => {
    if (!anyCount) return null
    return sumProductCounts(tabStores) ?? (tabStores.length === 0 ? 0 : null)
  }
  return [
    { key: 'all', service: null, productCount: countOf(list) },
    ...sections.map((service) => ({
      key: service.key,
      service,
      productCount: countOf(storesForService(list, service.key)),
    })),
  ]
}

/**
 * The section tab the page is on: `?service=` when it names one of `tabs`, else null («الكل»).
 * `global` and a seller's foreign section have no tab, so they open «الكل».
 *
 * @param {string | null | undefined} requestedService
 * @param {ProductListTab[]} tabs
 * @returns {string | null}
 */
export function activeListService(requestedService, tabs) {
  const key = productServiceByKey(requestedService)?.key
  return key && tabs.some((tab) => tab.key === key) ? key : null
}

/**
 * The store a section tab lists: the one in the link (`?store_id=`) when it is in the section, else
 * the section's only store, else null: the page asks for one.
 *
 * @param {{ service: string, requestedStoreId?: string | null, stores: StoreLike[] }} input
 * @returns {string | null}
 */
export function sectionStoreId({ service, requestedStoreId, stores }) {
  const sectionStores = storesForService(stores, service)
  const wanted = String(requestedStoreId ?? '').trim()
  if (wanted && sectionStores.some((store) => String(store?.id) === wanted)) return wanted
  if (sectionStores.length === 1 && sectionStores[0]?.id != null) return String(sectionStores[0].id)
  return null
}

/**
 * `?store_id=` after moving to another tab: kept when the store is in the new section (from «الكل»
 * filtered on a restaurant to «مطاعم»), dropped otherwise and on «الكل», which lists everything.
 *
 * @param {{ nextService: string | null, storeId?: string | null, stores: StoreLike[] }} input
 * @returns {string | null}
 */
export function storeIdForTab({ nextService, storeId, stores }) {
  const id = String(storeId ?? '').trim()
  if (!nextService || !id) return null
  const store = (Array.isArray(stores) ? stores : []).find((s) => String(s?.id) === id)
  return store && storeServiceKey(store.storeType) === nextService ? id : null
}

/**
 * The section a product row belongs to, from its store: a section, `global` (every store outside
 * the four), or null when its store is not in the list.
 *
 * @param {string | number | null | undefined} storeId
 * @param {Map<string, StoreLike>} storesById
 * @returns {import('../../constants/services.js').ProductService | null}
 */
export function productRowService(storeId, storesById) {
  if (storeId == null || String(storeId) === '') return null
  const store = storesById.get(String(storeId))
  return store ? productServiceByKey(storeServiceKey(store.storeType)) : null
}
