// «رسم الاشتراك» (the store's subscription fee) form helpers — shared by the store create and edit pages.

/** Who pays the fee: added to the customer's price, or deducted from what the merchant is owed. */
export const FEE_MODES = /** @type {const} */ (['customer', 'merchant'])

/**
 * The backend's `fee_mode`, defaulting to the customer (every store before the choice existed).
 * @param {unknown} value
 * @returns {'customer' | 'merchant'}
 */
export function normalizeFeeMode(value) {
  return value === 'merchant' ? 'merchant' : 'customer'
}

/**
 * Parses the field's text into a percent the backend accepts (0–100, two decimals).
 * An empty field means 0. Returns null when the text is not a valid percent.
 * @param {string} value
 * @returns {number | null}
 */
export function parseContractPercentInput(value) {
  const trimmed = String(value ?? '').trim()
  if (!trimmed) return 0
  const percent = Number(trimmed)
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) return null
  return Math.round(percent * 100) / 100
}

/**
 * What one product shows for each party, the way the backend prices it: the customer's price,
 * what the merchant is paid, and Taswouk's fee.
 * @param {number} storePrice — the merchant's own price
 * @param {number} percent
 * @param {'customer' | 'merchant'} feeMode
 */
export function feeExample(storePrice, percent, feeMode) {
  const fee = Math.round(storePrice * percent) / 100
  return feeMode === 'merchant'
    ? { customer: storePrice, merchant: storePrice - fee, taswouk: fee }
    : { customer: storePrice + fee, merchant: storePrice, taswouk: fee }
}
