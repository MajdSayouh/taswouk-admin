/**
 * Product counts per store, from `all_products_count` on GET /api/stores/ (every
 * product of the store, inactive ones included — what the products list shows
 * for it). A backend without the field leaves `allProductsCount` null; these
 * helpers then return null so the page shows nothing rather than a wrong 0.
 */

/** Sections the dashboard home breaks the catalogue into, in display order. */
export const PRODUCT_COUNT_SECTIONS = ['syrian', 'global', 'mall', 'restaurant', 'pharmacy']

/**
 * @param {unknown} value
 * @returns {number | null}
 */
export function parseProductCount(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : null
}

/**
 * Products held by the given stores, or null when none of them carries a count.
 *
 * @param {Array<{ allProductsCount?: number | null }>} stores
 * @returns {number | null}
 */
export function sumProductCounts(stores) {
  let total = null
  for (const store of stores ?? []) {
    const n = store?.allProductsCount
    if (typeof n === 'number') total = (total ?? 0) + n
  }
  return total
}

/**
 * Products per store type (`syrian`, `global`, `mall`, `restaurant`, `pharmacy`).
 * A store without a type counts as `global`, as everywhere else in the panel.
 * Returns null when no store carries a count.
 *
 * @param {Array<{ storeType?: string | null, allProductsCount?: number | null }>} stores
 * @returns {Record<string, number> | null}
 */
export function productCountsByStoreType(stores) {
  /** @type {Record<string, number>} */
  const counts = Object.fromEntries(PRODUCT_COUNT_SECTIONS.map((type) => [type, 0]))
  let any = false
  for (const store of stores ?? []) {
    const n = store?.allProductsCount
    if (typeof n !== 'number') continue
    any = true
    const type = store.storeType || 'global'
    counts[type] = (counts[type] ?? 0) + n
  }
  return any ? counts : null
}
