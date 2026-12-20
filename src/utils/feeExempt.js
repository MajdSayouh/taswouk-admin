/**
 * Leaving the app's percentage («رسم الاشتراك») off a product, a group of them, a category or a
 * whole store while its offer runs (owner, 2026-12-20).
 *
 * The server alone decides which price carries the fee; the dashboard sends the switch and shows
 * why a product is exempt. All of it reaches the admin only: a merchant is sent null.
 */

/** Why no fee is taken on a product: itself, its category, or its store's offer. */
export const FEE_EXEMPT_REASONS = /** @type {const} */ (['product', 'category', 'store'])

/**
 * @param {unknown} raw — a product from the API
 * @returns {'product' | 'category' | 'store' | null}
 */
export function feeExemptReason(raw) {
  const reason = /** @type {any} */ (raw)?.fee_exempt_reason
  return FEE_EXEMPT_REASONS.includes(reason) ? reason : null
}

/**
 * The form's switch as `fee_exempt`, or null to leave the key out. The form holds null for anyone
 * but the admin, and the backend refuses the key from them; a new product sends it only when on.
 * @param {{ feeExempt?: boolean | null }} form
 * @param {{ creating?: boolean }} [options]
 * @returns {boolean | null}
 */
export function feeExemptField(form, { creating = false } = {}) {
  if (form?.feeExempt == null) return null
  return form.feeExempt || !creating ? Boolean(form.feeExempt) : null
}

/** @param {{ productIds: Array<number | string>, feeExempt: boolean }} input */
export function buildBulkFeeExemptPayload({ productIds, feeExempt }) {
  const ids = [...new Set(productIds.map((id) => Number(id)).filter(Number.isInteger))]
  return { product_ids: ids, fee_exempt: Boolean(feeExempt) }
}

/**
 * @param {unknown} data
 * @returns {{ updated: number[], unchanged: number }}
 */
export function normalizeBulkFeeExemptResult(data) {
  const body = data && typeof data === 'object' ? /** @type {Record<string, any>} */ (data) : {}
  return {
    updated: Array.isArray(body.updated) ? body.updated.map(Number) : [],
    unchanged: Number(body.unchanged ?? 0) || 0,
  }
}
