// The order as its merchant reads it: their products at their own prices, the subscription fee when
// they are the one who pays it, and what they are owed. Every figure is their e-invoice's (backend
// `orders.invoice`, viewer `seller`), which says nothing of the customer's payment or of a fee the
// customer pays; the same lines and names as the merchant app.
import { cancelledScope } from './orderStatement.js'

/** @param {unknown} value */
function cents(value) {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? Math.round(n * 100) : 0
}

/**
 * @param {ReturnType<typeof import('./orderDetail.js').normalizeOrderDetail> | null | undefined} detail
 * @returns {{
 *   cancelled: 'none' | 'some' | 'all'
 *   products: number, fee: number, adjustment: number, due: number
 *   fees: { key: string, name: string, percent: number | null, amount: number }[]
 * } | null} `fee` and `adjustment` carry their sign. `fees`: the store rows the fee was taken on.
 *   Null when a row has no e-invoice (an outside-shop or a legacy mall order): what the merchant
 *   is owed is then not known here.
 */
export function merchantStatement(detail) {
  if (!detail) return null
  const parts = detail.parts ?? []
  const rows = parts.length > 0 ? parts : [{ orderId: detail.id, sellerName: detail.storeName, invoice: detail.invoice }]
  if (rows.some((row) => !row.invoice)) return null

  const sum = (field) => rows.reduce((total, row) => total + cents(row.invoice[field]), 0) / 100
  const fee = sum('merchantFee')
  return {
    cancelled: cancelledScope(detail),
    products: sum('storeGross'),
    fee: fee === 0 ? 0 : -fee,
    adjustment: sum('merchantAdjustments'),
    due: sum('storeTotal'),
    fees: rows
      .filter((row) => cents(row.invoice.merchantFee) !== 0)
      .map((row) => ({
        key: String(row.orderId ?? row.sellerName),
        name: row.sellerName,
        percent: row.invoice.merchantFeePercent,
        amount: row.invoice.merchantFee,
      })),
  }
}
