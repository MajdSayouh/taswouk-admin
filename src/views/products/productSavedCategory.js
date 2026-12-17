// The category a saved product is in, read back into its edit form: `category_id` (or its
// name) looked up in a category tree (`flattenCategoryTree` rows). Pure, for node --test.
// Moved out of ProductEditPage unchanged; `mergeCategoryRows` added for the fix (2026-12-17).

/**
 * @typedef {{ id: string | number, name?: string | null }} CategoryRow
 * @typedef {{ id: string | number, name?: string | null, categoryId?: string | number | null }} SubcategoryRow
 */

/**
 * @param {CategoryRow[]} categories
 * @param {unknown} value — an id or a name
 */
export function findCategoryMatch(categories, value) {
  const normalized = String(value ?? '').trim()
  if (!normalized) return null
  const byId = categories.find((c) => String(c.id ?? '').trim() === normalized)
  if (byId) return { id: String(byId.id), name: String(byId.name ?? '').trim() }
  const target = normalized.toLowerCase()
  const byName = categories.find((c) => String(c.name ?? '').trim().toLowerCase() === target)
  if (byName) return { id: String(byName.id), name: String(byName.name ?? '').trim() }
  return null
}

/**
 * @param {SubcategoryRow[]} subcategories
 * @param {string | number} categoryId — '' for any category
 * @param {unknown} value — an id or a name
 */
export function findSubcategoryMatch(subcategories, categoryId, value) {
  const normalized = String(value ?? '').trim()
  if (!normalized) return null
  const scoped = subcategories.filter((s) => !categoryId || String(s.categoryId) === String(categoryId))
  const byId = scoped.find((s) => String(s.id ?? '').trim() === normalized)
  if (byId) {
    return {
      id: String(byId.id),
      name: String(byId.name ?? '').trim(),
      categoryId: String(byId.categoryId ?? ''),
    }
  }
  const target = normalized.toLowerCase()
  const byName = scoped.find((s) => String(s.name ?? '').trim().toLowerCase() === target)
  if (byName) {
    return {
      id: String(byName.id),
      name: String(byName.name ?? '').trim(),
      categoryId: String(byName.categoryId ?? ''),
    }
  }
  return null
}

/**
 * The form's category fields for a saved product. A category the tree does not hold comes out
 * with empty ids (only the names are kept).
 *
 * @param {Record<string, any>} raw — the product as the API sends it
 * @param {{ categories: CategoryRow[], subcategories: SubcategoryRow[] }} tree
 * @returns {{ categoryId: string, category: string, subCategoryId: string, subCategory: string }}
 */
export function resolveSavedCategory(raw, { categories, subcategories }) {
  const rawCategoryId = raw?.category_id ?? raw?.category_details?.id ?? null
  const asCategory = findCategoryMatch(categories, rawCategoryId)
  const asSubcategory =
    asCategory == null ? findSubcategoryMatch(subcategories, '', rawCategoryId) : null

  const fallbackCategoryByName = findCategoryMatch(categories, raw?.category)
  const fallbackSubByName = findSubcategoryMatch(
    subcategories,
    fallbackCategoryByName?.id ?? '',
    raw?.sub_category,
  )

  const nextCategoryId =
    asCategory?.id ??
    asSubcategory?.categoryId ??
    fallbackCategoryByName?.id ??
    fallbackSubByName?.categoryId ??
    ''
  const nextCategoryName =
    categories.find((c) => String(c.id) === String(nextCategoryId))?.name ??
    fallbackCategoryByName?.name ??
    (raw?.category != null
      ? String(raw.category).trim()
      : raw?.category_details?.parent?.name != null
        ? String(raw.category_details.parent.name).trim()
        : '')

  const subcategoryFromId =
    asSubcategory != null ? findSubcategoryMatch(subcategories, nextCategoryId, asSubcategory.id) : null
  const subcategoryMatch =
    subcategoryFromId ??
    findSubcategoryMatch(
      subcategories,
      nextCategoryId,
      raw?.sub_category ?? raw?.category_details?.name,
    )
  const nextSubCategoryId = subcategoryMatch?.id ?? ''
  const nextSubCategoryName =
    subcategoryMatch?.name ??
    (raw?.sub_category != null
      ? String(raw.sub_category).trim()
      : raw?.category_details?.depth > 0 && raw?.category_details?.name != null
        ? String(raw.category_details.name).trim()
        : '')
  return {
    categoryId: nextCategoryId,
    category: nextCategoryName,
    subCategoryId: nextSubCategoryId,
    subCategory: nextSubCategoryName,
  }
}

/**
 * Two trees' rows as one lookup, the first one's first: a product's own section, then the tree
 * sent without `scope`, where a product saved before sections were enforced can sit. A row in both
 * (same id) is kept once; a name in both resolves to the first tree's, the product's section.
 *
 * @template {{ id: string | number }} T
 * @param {T[] | null | undefined} first
 * @param {T[] | null | undefined} then
 * @returns {T[]}
 */
export function mergeCategoryRows(first, then) {
  const seen = new Set()
  /** @type {T[]} */
  const out = []
  for (const row of [...(Array.isArray(first) ? first : []), ...(Array.isArray(then) ? then : [])]) {
    const key = String(row?.id ?? '')
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(row)
  }
  return out
}
