/**
 * The whole store at once — an offer on every product, or every price moved by a percent.
 *
 * Only the rule travels: the server prices each product from its own figures
 * (`products.store_pricing`), so the dashboard never computes a price itself.
 * The figure validation mirrors the server's, so a bad entry is caught before a
 * round trip; the server still has the last word.
 */

/** Rounding steps offered per store currency, in that currency. */
export const ROUND_STEPS = /** @type {const} */ ({
  SYP: [5, 10, 50, 100, 500, 1000],
  USD: [0.05, 0.1, 0.5, 1],
})

export const MAX_INCREASE_PERCENT = 1000

/** Requests that walk a whole catalogue may outlast the client's default 30 s. */
export const STORE_PRICING_TIMEOUT_MS = 120_000

/** @param {unknown} currency */
export function normalizeCurrency(currency) {
  return String(currency ?? '').trim().toUpperCase() === 'USD' ? 'USD' : 'SYP'
}

/** @param {unknown} currency */
export function roundStepsFor(currency) {
  return ROUND_STEPS[normalizeCurrency(currency)]
}

/**
 * The percentage, or null when the server would refuse it: above 0, at most two
 * decimals, up to 1000% for a raise and under 100% for a cut.
 *
 * @param {'increase' | 'decrease'} direction
 * @param {unknown} raw
 * @returns {number | null}
 */
export function parsePriceChangePercent(direction, raw) {
  if (raw == null || raw === '') return null
  const value = typeof raw === 'number' ? raw : Number(String(raw).trim().replace(',', '.'))
  if (!Number.isFinite(value) || value <= 0) return null
  // Two decimals at most; the tolerance absorbs float noise (7.1 * 100 = 709.9999…).
  if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-6) return null
  if (direction === 'increase') return value <= MAX_INCREASE_PERCENT ? value : null
  if (direction === 'decrease') return value < 100 ? value : null
  return null
}

/**
 * @param {{ direction: 'increase' | 'decrease', percent: number, roundTo?: number | null, expectedLastAdjustmentId?: number | null }} input
 */
export function buildPriceChangePayload({ direction, percent, roundTo = null, expectedLastAdjustmentId = null }) {
  const payload = { direction, percent }
  if (roundTo != null && Number(roundTo) > 0) payload.round_to = Number(roundTo)
  if (expectedLastAdjustmentId != null && Number.isInteger(Number(expectedLastAdjustmentId))) {
    payload.expected_last_adjustment_id = Number(expectedLastAdjustmentId)
  }
  return payload
}

/** @param {unknown} rows */
function normalizeSkipped(rows) {
  return Array.isArray(rows)
    ? rows.map((row) => ({
        id: Number(row?.id),
        name: String(row?.name ?? ''),
        reason: String(row?.reason ?? ''),
      }))
    : []
}

/** @param {unknown} value */
function numberOrNull(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/**
 * The preview and the applied change share one shape.
 * @param {unknown} data
 */
export function normalizePriceChangeResult(data) {
  const body = data && typeof data === 'object' ? /** @type {Record<string, any>} */ (data) : {}
  return {
    currency: normalizeCurrency(body.currency),
    percent: Number(body.percent ?? 0),
    roundTo: numberOrNull(body.round_to),
    total: Number(body.total ?? 0),
    updated: Array.isArray(body.updated) ? body.updated.map(Number) : [],
    skipped: normalizeSkipped(body.skipped),
    pendingUpdated: Number(body.pending_updated ?? 0),
    bundlesUpdated: Number(body.bundles_updated ?? 0),
    sample: Array.isArray(body.sample)
      ? body.sample.map((row) => ({
          id: Number(row?.id),
          name: String(row?.name ?? ''),
          before: Number(row?.before ?? 0),
          after: Number(row?.after ?? 0),
          offerBefore: numberOrNull(row?.offer_before),
          offerAfter: numberOrNull(row?.offer_after),
        }))
      : [],
    lastAdjustmentId: Number(body.last_adjustment_id ?? 0),
    adjustmentId: numberOrNull(body.adjustment_id),
  }
}

/** @param {unknown} data */
export function normalizeAdjustments(data) {
  return Array.isArray(data)
    ? data.map((row) => ({
        id: Number(row?.id),
        percent: Number(row?.percent ?? 0),
        roundTo: numberOrNull(row?.round_to),
        productsCount: Number(row?.products_count ?? 0),
        bundlesCount: Number(row?.bundles_count ?? 0),
        createdAt: row?.created_at ?? null,
        actorName: String(row?.actor_name ?? ''),
        revertedAt: row?.reverted_at ?? null,
        revertedByName: String(row?.reverted_by_name ?? ''),
        canUndo: Boolean(row?.can_undo),
      }))
    : []
}

/** @param {unknown} data */
export function normalizeUndoResult(data) {
  const body = data && typeof data === 'object' ? /** @type {Record<string, any>} */ (data) : {}
  return {
    restored: Array.isArray(body.restored) ? body.restored.map(Number) : [],
    skipped: normalizeSkipped(body.skipped),
    bundlesRestored: Number(body.bundles_restored ?? 0),
  }
}

/**
 * `feeExempt` is the admin's: the store carries no app percentage while the offer runs. A seller
 * leaves it out, and what the admin chose stays. Removing the offer ends it on the server.
 * @param {{ action: 'apply' | 'remove', discountType?: 'percent' | 'amount', value?: number, feeExempt?: boolean }} input
 */
export function buildStoreOfferPayload({ action, discountType, value, feeExempt }) {
  if (action === 'remove') return { action: 'remove' }
  return {
    action: 'apply',
    discount_type: discountType,
    value,
    ...(typeof feeExempt === 'boolean' ? { fee_exempt: feeExempt } : {}),
  }
}

/** @param {unknown} data */
export function normalizeStoreOfferResult(data) {
  const body = data && typeof data === 'object' ? /** @type {Record<string, any>} */ (data) : {}
  return {
    total: Number(body.total ?? 0),
    updated: Array.isArray(body.updated) ? body.updated.map(Number) : [],
    skipped: normalizeSkipped(body.skipped),
  }
}

/**
 * «+10%» / «−7.5%» — the sign is the direction.
 * @param {number} percent
 */
export function formatSignedPercent(percent) {
  const n = Number(percent)
  if (!Number.isFinite(n) || n === 0) return '0%'
  const abs = Math.abs(n)
  const text = Number.isInteger(abs) ? String(abs) : String(Number(abs.toFixed(2)))
  return `${n > 0 ? '+' : '−'}${text}%`
}

/**
 * A price in the store's currency, as the sample shows it.
 * @param {number | null} value
 * @param {unknown} currency
 */
export function formatStorePrice(value, currency) {
  if (value == null || !Number.isFinite(Number(value))) return '—'
  const usd = normalizeCurrency(currency) === 'USD'
  const text = Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })
  return usd ? `$${text}` : `${text} ل.س`
}
