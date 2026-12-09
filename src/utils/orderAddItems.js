/**
 * «إضافة صنف» (owner, 2026-12-09): an admin adds lines to one store's part of an order that
 * is still pending, confirmed or preparing, instead of opening a second order for the same
 * customer. Only that store's products; the server notifies the store and the customer.
 *
 * Backend: GET /api/orders/{order_id}/items/addable and POST /api/orders/{order_id}/items/add,
 * where `order_id` is the store row (`items[].order_id`), as for /items/remove.
 */

/** Part statuses that take additions — narrower than removal, which also allows out_for_delivery. */
export const ADDABLE_STATUSES = new Set(['pending', 'confirmed', 'preparing'])

export const ADD_QUANTITY_MAX = 999
export const ADD_LINES_MAX = 50
/** The checkout's limit on a line note (`OrderItemInSchema.note`). */
export const ADD_NOTE_MAX = 300
export const ADDABLE_PAGE_SIZE = 20
/** The backend's cap on `page_size`. */
export const ADDABLE_PAGE_SIZE_MAX = 50

/** @param {unknown} value */
function toNumber(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/** A count or null; `stock: null` means the product's stock is not tracked. */
function toStock(value) {
  const n = toNumber(value)
  return n == null ? null : Math.max(0, Math.floor(n))
}

/** @param {number} value */
function cents(value) {
  return Math.round(Number(value) * 100)
}

/**
 * The store parts of an order an admin may add lines to.
 *
 * Mirrors the remove action: a store row (`orderType` 'store') with its own id and line ids
 * (a legacy mall row has neither), in pending, confirmed or preparing, and not an order of
 * outside-shop links. An order with no `parts` is its own single part, addressed by the row
 * id its lines carry.
 *
 * @param {ReturnType<typeof import('./orderDetail.js').normalizeOrderDetail> | null | undefined} detail
 * @param {{ isAdmin: boolean }} viewer
 * @returns {{ orderId: number, storeName: string }[]}
 */
export function addableParts(detail, { isAdmin }) {
  if (!isAdmin || !detail || detail.isMock) return []
  const items = Array.isArray(detail.items) ? detail.items : []
  const declared = Array.isArray(detail.parts) ? detail.parts : []
  const parts =
    declared.length > 0
      ? declared
      : [
          {
            orderId: items.find((item) => item.orderId != null)?.orderId ?? null,
            orderType: detail.orderType,
            sellerName: detail.storeName ?? '',
            status: detail.status,
          },
        ]
  const onlyPart = parts.length === 1

  return parts
    .filter((part) => {
      if (part.orderType !== 'store' || part.orderId == null) return false
      if (!ADDABLE_STATUSES.has(part.status)) return false
      const lines = items.filter((item) => item.orderId != null && String(item.orderId) === String(part.orderId))
      if (!lines.some((item) => item.itemId != null)) return false
      return !isExternalPart(part, lines, onlyPart && Boolean(detail.isExternal))
    })
    .map((part) => ({ orderId: Number(part.orderId), storeName: String(part.sellerName ?? '') }))
}

/**
 * An outside-shop order: the "External" store, or lines that are links to another site
 * rather than products (the same signal `isExternalOrderRaw` reads off a whole order).
 * Also what keeps «العربون» off outside-shop orders (`orderDeposits.js`).
 */
export function isExternalPart(part, lines, orderIsExternal) {
  if (orderIsExternal) return true
  if (String(part.sellerName ?? '').trim().toLowerCase() === 'external') return true
  return lines.some((item) => Boolean(item.productExternalUrl) || item.productId == null)
}

/**
 * @typedef {{ variantId: number, name: string, price: number, stock: number | null }} AddableVariant
 * @typedef {{
 *   productId: number, name: string, image: string | null, price: number, stock: number | null,
 *   hasVariants: boolean, variants: AddableVariant[]
 * }} AddableProduct
 */

/**
 * GET …/items/addable → numbers in place of the API's decimal strings.
 * @param {unknown} data
 * @returns {{ count: number, page: number, pageSize: number, results: AddableProduct[] }}
 */
export function normalizeAddable(data) {
  const raw = data && typeof data === 'object' ? /** @type {Record<string, any>} */ (data) : {}
  const rows = Array.isArray(raw.results) ? raw.results : []
  return {
    count: toNumber(raw.count) ?? rows.length,
    page: toNumber(raw.page) ?? 1,
    pageSize: toNumber(raw.page_size) ?? ADDABLE_PAGE_SIZE,
    results: rows
      .filter((row) => row && toNumber(row.product_id) != null)
      .map((row) => ({
        productId: Number(row.product_id),
        name: String(row.name ?? '').trim(),
        image: row.image ? String(row.image) : null,
        price: toNumber(row.price) ?? 0,
        stock: toStock(row.stock),
        hasVariants: Boolean(row.has_variants),
        variants: (Array.isArray(row.variants) ? row.variants : [])
          .filter((variant) => variant && toNumber(variant.variant_id) != null)
          .map((variant) => ({
            variantId: Number(variant.variant_id),
            name: String(variant.name ?? '').trim(),
            price: toNumber(variant.price) ?? 0,
            stock: toStock(variant.stock),
          })),
      })),
  }
}

/**
 * @typedef {{
 *   key: string, productId: number, name: string, image: string | null,
 *   hasVariants: boolean, variants: AddableVariant[], variantId: number | null,
 *   price: number, stock: number | null, quantity: number, note: string,
 *   previousPrice: number | null
 * }} AddLine
 */

/** Whether a product (or one of its variants) can be put in the list at all. */
export function isProductAddable(product) {
  if (product.hasVariants) return product.variants.some((variant) => variant.stock !== 0)
  return product.stock !== 0
}

/**
 * Puts a product in the list: a product without variants already there gets one more;
 * anything else is a new line (a product with variants waits for its variant).
 * @param {AddLine[]} lines
 * @param {AddableProduct} product
 * @param {string} key - for a new line
 * @returns {AddLine[]}
 */
export function addProductLine(lines, product, key) {
  if (!product.hasVariants) {
    const existing = lines.find((line) => line.productId === product.productId && line.variantId == null)
    if (existing) {
      return lines.map((line) =>
        line === existing ? { ...line, quantity: clampQuantity(line.quantity + 1, line) } : line,
      )
    }
  }
  if (lines.length >= ADD_LINES_MAX) return lines
  return [
    ...lines,
    {
      key,
      productId: product.productId,
      name: product.name,
      image: product.image,
      hasVariants: product.hasVariants,
      variants: product.variants,
      variantId: null,
      price: product.price,
      stock: product.hasVariants ? null : product.stock,
      quantity: 1,
      note: '',
      previousPrice: null,
    },
  ]
}

/**
 * The line with `variantId` chosen: its price and stock become the variant's.
 * @param {AddLine} line
 * @param {number | null} variantId
 * @returns {AddLine}
 */
export function selectVariant(line, variantId) {
  const variant = line.variants.find((candidate) => candidate.variantId === variantId)
  if (!variant) return { ...line, variantId: null, stock: null, previousPrice: null }
  const next = { ...line, variantId: variant.variantId, price: variant.price, stock: variant.stock, previousPrice: null }
  return { ...next, quantity: clampQuantity(line.quantity, next) }
}

/** At most 999, and at most the stock when it is tracked. */
export function lineMaxQuantity(line) {
  return line.stock == null ? ADD_QUANTITY_MAX : Math.min(ADD_QUANTITY_MAX, line.stock)
}

/** A whole quantity between 1 and the line's maximum. */
export function clampQuantity(value, line) {
  const n = Math.floor(Number(value))
  const max = Math.max(1, lineMaxQuantity(line))
  if (!Number.isFinite(n) || n < 1) return 1
  return Math.min(n, max)
}

/** @param {Pick<AddLine, 'price' | 'quantity'>} line */
export function lineTotal(line) {
  return (cents(line.price) * Math.max(0, Math.floor(Number(line.quantity) || 0))) / 100
}

/** The sum of the addition, at the shown prices. */
export function additionTotal(lines) {
  return lines.reduce((sum, line) => sum + cents(line.price) * Math.max(0, Math.floor(Number(line.quantity) || 0)), 0) / 100
}

/**
 * What stops a line from being sent, or null.
 * @param {AddLine} line
 * @returns {'variant' | 'stock' | 'quantity' | null}
 */
export function lineProblem(line) {
  if (line.hasVariants && line.variantId == null) return 'variant'
  if (line.stock === 0) return 'stock'
  const q = Number(line.quantity)
  if (!Number.isInteger(q) || q < 1 || q > lineMaxQuantity(line)) return 'quantity'
  return null
}

/** @param {AddLine[]} lines */
export function canSubmitLines(lines) {
  return lines.length > 0 && lines.length <= ADD_LINES_MAX && lines.every((line) => lineProblem(line) == null)
}

/**
 * The body of POST …/items/add. `expected_price` is the unit price the admin was shown, so
 * the server refuses to charge more without asking again.
 * @param {AddLine[]} lines
 */
export function buildAddItemsBody(lines) {
  return {
    items: lines.map((line) => {
      const note = String(line.note ?? '').trim().slice(0, ADD_NOTE_MAX)
      return {
        product_id: line.productId,
        variant_id: line.variantId ?? null,
        quantity: Math.floor(Number(line.quantity)),
        note: note || null,
        expected_price: Number.isFinite(Number(line.price)) ? Number(line.price) : null,
      }
    }),
  }
}

/**
 * @typedef {{ productId: number, variantId: number | null, name: string, expectedPrice: number | null, price: number }} PriceChange
 */

/**
 * The checkout's price-change answer (`orders.coupon_errors.PricesChangedError`): 409 with
 * `{ detail, code: "PRICES_CHANGED", items: [{ product_id, variant_id, name, expected_price, price }] }`.
 * Takes the dashboard's `ApiError` (`status`, `data`) or a raw axios error.
 * @param {unknown} error
 * @returns {{ detail: string, items: PriceChange[] } | null}
 */
export function parsePricesChanged(error) {
  if (!error || typeof error !== 'object') return null
  const err = /** @type {Record<string, any>} */ (error)
  const data = err.data ?? err.response?.data
  if (!data || typeof data !== 'object' || data.code !== 'PRICES_CHANGED') return null
  const items = (Array.isArray(data.items) ? data.items : [])
    .filter((item) => item && toNumber(item.product_id) != null && toNumber(item.price) != null)
    .map((item) => ({
      productId: Number(item.product_id),
      variantId: toNumber(item.variant_id),
      name: String(item.name ?? '').trim(),
      expectedPrice: toNumber(item.expected_price),
      price: Number(item.price),
    }))
  return { detail: typeof data.detail === 'string' ? data.detail : '', items }
}

/**
 * The lines at the server's new prices, each remembering the price it was shown at, so the
 * admin sees what rose and the next confirmation sends the new price as `expected_price`.
 * @param {AddLine[]} lines
 * @param {PriceChange[]} changes
 * @returns {AddLine[]}
 */
export function applyPriceChanges(lines, changes) {
  const sameRow = (change, productId, variantId) =>
    change.productId === productId && (change.variantId ?? null) === (variantId ?? null)
  return lines.map((line) => {
    const change = changes.find((candidate) => sameRow(candidate, line.productId, line.variantId))
    if (!change) return line
    return {
      ...line,
      previousPrice: line.price,
      price: change.price,
      variants: line.variants.map((variant) =>
        sameRow(change, line.productId, variant.variantId) ? { ...variant, price: change.price } : variant,
      ),
    }
  })
}
