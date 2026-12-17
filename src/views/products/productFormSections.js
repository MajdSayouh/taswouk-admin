// Product form (owner, 2026-12-14): its sections and what each still needs, the offer's discount,
// the required fields, and the store remembered between new products. Display and validation only:
// what is sent to the API is built as before (utils/productWritePayload.js, variantBuilder.js).

/** In page order. */
export const PRODUCT_FORM_SECTIONS = ['basic', 'category', 'pricing', 'media', 'variants']

/** @param {string} key */
export const productSectionId = (key) => `product-section-${key}`
/** @param {string} key */
export const productFieldId = (key) => `product-field-${key}`

/** Scrolls to a section without touching the address (the edit page's #variants keeps working). */
export function scrollToProductSection(sectionKey) {
  globalThis.document?.getElementById(productSectionId(sectionKey))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

/** Brings a field into view and focuses it (the first one missing on a failed save). */
export function focusProductField(fieldKey) {
  const el = globalThis.document?.getElementById(productFieldId(fieldKey))
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  el.focus?.({ preventScroll: true })
}

/**
 * Back to the top of the page. The layout's <main> is not height-limited, so the window is what
 * scrolls today; both are asked, so this keeps working if <main> becomes the scroller.
 */
export function scrollProductPageToTop() {
  globalThis.document?.getElementById('dashboard-scroll-container')?.scrollTo?.({ top: 0, behavior: 'smooth' })
  globalThis.window?.scrollTo?.({ top: 0, behavior: 'smooth' })
}

/** Space between the floating save bar and the bottom of the screen, in px. */
export const SAVE_BAR_GAP = 16

/**
 * Where the save bar floats while its place at the end of the form is below the screen. CSS
 * `sticky` cannot do it here: the layout's <main> has overflow set but does not scroll itself.
 * @param {{ left: number, width: number, bottom: number } | null | undefined} slotRect where the bar sits in the form
 * @param {number} viewportHeight
 * @returns {{ left: number, width: number } | null} null keeps the bar in its place
 */
export function saveBarFloatBox(slotRect, viewportHeight, gap = SAVE_BAR_GAP) {
  if (!slotRect || !(slotRect.width > 0) || !(viewportHeight > 0)) return null
  if (slotRect.bottom <= viewportHeight - gap) return null
  return { left: Math.round(slotRect.left), width: Math.round(slotRect.width) }
}

/** Required fields in page order, for scrolling to the first one missing. */
export const REQUIRED_FIELD_ORDER = ['storeId', 'name']

const text = (v) => String(v ?? '').trim()

/**
 * Fields the API requires (ProductCreateSchema: store_id and name; an edit keeps its store).
 * @param {{ storeId?: unknown, name?: unknown }} form
 * @param {{ mode: 'create' | 'edit' }} options
 * @returns {Record<string, string>} field → i18n key of its message
 */
export function productFormErrors(form, { mode }) {
  /** @type {Record<string, string>} */
  const errors = {}
  if (mode === 'create' && !text(form.storeId)) errors.storeId = 'products.editor.storeRequired'
  if (!text(form.name)) errors.name = 'products.editor.nameRequired'
  return errors
}

/** @param {Record<string, string>} errors */
export function firstErrorField(errors) {
  return REQUIRED_FIELD_ORDER.find((key) => errors[key]) ?? null
}

/**
 * The offer as a percentage off the price (rounded), or null when there is nothing to show.
 * @param {unknown} price
 * @param {unknown} offerPrice
 */
export function discountPercent(price, offerPrice) {
  const p = Number(price)
  const o = Number(offerPrice)
  if (!(p > 0) || !(o > 0) || o >= p) return null
  return Math.round((1 - o / p) * 100)
}

/**
 * A live warning while the offer is typed: an offer price not below the price.
 * @param {{ isOffer?: boolean, price?: unknown, newPrice?: unknown }} form
 * @returns {'notLower' | null}
 */
export function offerPriceProblem({ isOffer, price, newPrice }) {
  if (!isOffer || text(newPrice) === '') return null
  const p = Number(price)
  const o = Number(newPrice)
  return Number.isFinite(o) && p > 0 && o >= p ? 'notLower' : null
}

/**
 * The picked category and subcategory, for «موضة ‹ حقائب يد».
 * @param {{ category?: unknown, subCategory?: unknown }} form
 */
export function categoryPath(form) {
  return [text(form.category), text(form.subCategory)].filter(Boolean)
}

/**
 * @typedef {'ok' | 'missing' | 'warning' | 'optional'} SectionStatus
 * ok ✓ · missing ! (a required field is empty) · warning ! (something to check) · optional
 */

/**
 * @param {{
 *   form: Record<string, any>,
 *   mode: 'create' | 'edit',
 *   imageCount?: number,
 *   variantCount?: number,
 *   variantsIncomplete?: boolean,
 * }} args
 * @returns {Record<string, SectionStatus>}
 */
export function productSectionStatuses({ form, mode, imageCount = 0, variantCount = 0, variantsIncomplete = false }) {
  const errors = productFormErrors(form, { mode })
  return {
    basic: errors.storeId || errors.name ? 'missing' : 'ok',
    category: text(form.categoryId) ? 'ok' : 'optional',
    pricing: offerPriceProblem(form) ? 'warning' : text(form.price) || variantCount > 0 ? 'ok' : 'optional',
    media: imageCount > 0 || form.videoFile ? 'ok' : 'optional',
    variants: variantsIncomplete ? 'missing' : variantCount > 0 ? 'ok' : 'optional',
  }
}

/**
 * Whether an update of the variant rows changed more than their on/off status. Switching a saved
 * variant on or off is saved at once (ProductEditPage), so it is no unsaved change.
 * @param {Record<string, unknown>[]} prev
 * @param {Record<string, unknown>[]} next
 */
export function variantRowsChangedBeyondStatus(prev, next) {
  if (prev === next) return false
  if (!Array.isArray(prev) || !Array.isArray(next) || prev.length !== next.length) return true
  return next.some((row, i) => {
    const old = prev[i]
    if (row === old) return false
    if (!row || !old) return true
    const keys = new Set([...Object.keys(old), ...Object.keys(row)])
    keys.delete('status')
    for (const key of keys) if (!Object.is(old[key], row[key])) return true
    return false
  })
}

/**
 * «حفظ وإضافة منتج تاني»: an empty form that keeps the store and the categories.
 * @param {Record<string, any>} form
 * @param {Record<string, any>} empty
 */
export function formForNextProduct(form, empty) {
  return {
    ...empty,
    storeId: form.storeId,
    categoryId: form.categoryId,
    category: form.category,
    subCategoryId: form.subCategoryId,
    subCategory: form.subCategory,
    extraCategoryIds: Array.isArray(form.extraCategoryIds) ? [...form.extraCategoryIds] : [],
  }
}

export const LAST_PRODUCT_STORE_KEY = 'dashboard.products.lastStoreId'

/** @returns {Storage | null} */
function defaultStorage() {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** The store the last new product went to. @param {Storage | null} [storage] */
export function readLastProductStore(storage = defaultStorage()) {
  try {
    return text(storage?.getItem(LAST_PRODUCT_STORE_KEY)) || null
  } catch {
    return null
  }
}

/** @param {unknown} storeId @param {Storage | null} [storage] */
export function writeLastProductStore(storeId, storage = defaultStorage()) {
  if (!text(storeId)) return
  try {
    storage?.setItem(LAST_PRODUCT_STORE_KEY, text(storeId))
  } catch {
    // Private mode or a full quota: the store just isn't remembered.
  }
}

/**
 * Each section remembers its own last store (owner, 2026-12-17), so picking «مطعم» starts on the
 * restaurant the last restaurant product went to, not on a pharmacy.
 * @param {string} serviceKey
 */
export function lastServiceStoreKey(serviceKey) {
  return `${LAST_PRODUCT_STORE_KEY}.${serviceKey}`
}

/** @param {string} serviceKey @param {Storage | null} [storage] */
export function readLastServiceStore(serviceKey, storage = defaultStorage()) {
  if (!text(serviceKey)) return null
  try {
    return text(storage?.getItem(lastServiceStoreKey(serviceKey))) || null
  } catch {
    return null
  }
}

/** @param {string} serviceKey @param {unknown} storeId @param {Storage | null} [storage] */
export function writeLastServiceStore(serviceKey, storeId, storage = defaultStorage()) {
  if (!text(serviceKey) || !text(storeId)) return
  try {
    storage?.setItem(lastServiceStoreKey(serviceKey), text(storeId))
  } catch {
    // Private mode or a full quota: the store just isn't remembered.
  }
}
