// The amount column of the orders list. The server's `total` is what is left to pay in cash: the
// wallet and any deposit are already off it, so on its own it read as the order's price.

/** @param {unknown} value */
function cents(value) {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? Math.round(n * 100) : 0
}

/**
 * What a row of the list keeps from the API beside its `total`.
 * @param {Record<string, any>} raw
 */
export function orderListMoney(raw) {
  const stores = Array.isArray(raw.stores) ? raw.stores : []
  return {
    // Already off `total`; a merchant is sent neither.
    walletAmountApplied: Number(raw.wallet_amount_applied ?? 0),
    depositAmount: Number(raw.deposit_amount ?? 0),
    // Every store row has its e-invoice, so for a merchant `total` is what they are owed.
    hasInvoice: stores.length > 0 ? stores.every((part) => Boolean(part?.invoice)) : Boolean(raw.invoice),
  }
}

/**
 * @param {Record<string, any>} order — a row of the list (query/fetchers/ordersList.js)
 * @returns {{ value: number, cash: number | null }} `value`: the order's value, however it is paid.
 *   `cash`: what the driver collects, when it is another figure; null when it is the same, and when
 *   the order or one of its stores is cancelled (a cancelled row keeps its amounts).
 *   For a merchant both are what they are owed: the server sends them no wallet and no deposit.
 */
export function orderListAmounts(order) {
  const total = cents(order.total)
  const value = total + cents(order.walletAmountApplied) + cents(order.depositAmount)
  const cancelled =
    order.status === 'cancelled' || (order.parts ?? []).some((part) => part.status === 'cancelled')
  return { value: value / 100, cash: value === total || cancelled ? null : total / 100 }
}
