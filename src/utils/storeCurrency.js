// Changing a store's currency: the server rewrites every price at one exchange rate
// (POST /api/stores/{id}/convert-currency). The dashboard never computes a price itself.
import { normalizeCurrency } from './storePricing.js'

/**
 * @param {{ from: string, to: string, exchangeRate?: number | null, dryRun?: boolean }} input —
 *   `from` is the currency the user saw: a request repeated after a lost answer is then refused
 *   (409) instead of converting twice. No `exchangeRate`: the store's own, else the platform's.
 */
export function buildCurrencyConversionPayload({ from, to, exchangeRate = null, dryRun = false }) {
  return {
    target_currency: normalizeCurrency(to),
    expected_current_currency: normalizeCurrency(from),
    ...(exchangeRate != null ? { exchange_rate: exchangeRate } : {}),
    dry_run: dryRun,
  }
}

/** The preview and the conversion share one shape. @param {any} data */
export function normalizeCurrencyConversion(data) {
  const count = (value) => Number(value) || 0
  return {
    from: normalizeCurrency(data?.from_currency),
    to: normalizeCurrency(data?.to_currency),
    exchangeRate: count(data?.exchange_rate_used),
    products: count(data?.products_updated),
    variants: count(data?.variants_updated),
    bundles: count(data?.bundle_offers_updated),
    offersCleared: count(data?.offers_cleared),
    sample: (Array.isArray(data?.sample) ? data.sample : []).map((row, index) => ({
      key: `${row?.kind ?? ''}:${row?.id ?? index}`,
      name: String(row?.name ?? ''),
      before: count(row?.before),
      after: count(row?.after),
    })),
  }
}

/** A rate typed by hand: above zero, at most two decimals (the column's), or null. */
export function parseExchangeRate(value) {
  const rate = Number(String(value ?? '').trim() || NaN)
  if (!Number.isFinite(rate) || rate <= 0 || rate >= 10_000_000_000) return null
  return Math.round(rate * 100) / 100 || null
}
