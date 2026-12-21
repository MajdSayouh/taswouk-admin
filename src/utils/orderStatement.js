// The order's money as three short sums, for the admin: what the customer pays, what the merchant
// is owed, and what cash is left for Taswouk. Presentation only — every figure is the server's
// (`orders.invoice`), signed the way it enters the sum so each column adds up on screen.
//
// Order.compute_total_amount (backend) is the customer's sum:
//   products − coupon − progressive coupon + «مبلغ إضافي» + delivery fee = the order's value
//   the order's value − wallet − deposit = `total`, the cash the driver collects.

/** @param {unknown} value */
function cents(value) {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? Math.round(n * 100) : 0
}

/**
 * @param {ReturnType<typeof import('./orderDetail.js').normalizeOrderDetail> | null | undefined} detail
 * @returns {'none' | 'some' | 'all'} which of the order's store rows are cancelled. A cancelled row
 *   keeps its amounts on the server, so they are still inside every sum here.
 */
export function cancelledScope(detail) {
  if (!detail) return 'none'
  const parts = detail.parts ?? []
  const statuses = parts.length > 0 ? parts.map((part) => part.status) : [detail.status]
  const cancelled = statuses.filter((status) => status === 'cancelled').length
  if (cancelled === 0) return 'none'
  return cancelled === statuses.length ? 'all' : 'some'
}

/**
 * @param {ReturnType<typeof import('./orderDetail.js').normalizeOrderDetail> | null | undefined} detail
 * @param {ReturnType<typeof import('./orderContract.js').contractBreakdown>} contract
 * @returns {{
 *   cancelled: 'none' | 'some' | 'all'
 *   customer: {
 *     products: number, discount: number, progressiveDiscount: number, adjustment: number,
 *     deliveryFee: number, orderValue: number, wallet: number, deposit: number,
 *     difference: number, due: number,
 *   }
 *   merchant: { products: number, fee: number, adjustment: number, due: number } | null
 *   taswouk: {
 *     collected: number, paid: number, left: number, terms: { key: string, amount: number }[],
 *   } | null
 * } | null} amounts already carry their sign. `difference` is what the listed lines do not
 *   explain (a legacy mall row reports no wallet; the server never goes below 0), normally 0.
 *   `merchant` is null without the fee figures (an external-shop order); `taswouk` also when a row
 *   is cancelled, since no cash changes hands for it. `terms` add up to `left`.
 */
export function orderStatement(detail, contract) {
  if (!detail) return null

  const products = cents(detail.subtotal)
  const discount = -cents(detail.discountAmount)
  const progressiveDiscount = -cents(detail.progressiveDiscountApplied)
  const adjustment = cents(detail.adjustmentAmount)
  const deliveryFee = cents(detail.deliveryFee)
  const orderValue = products + discount + progressiveDiscount + adjustment + deliveryFee
  const wallet = -cents(detail.walletAmountApplied)
  const deposit = -cents(detail.depositAmount)
  const due = cents(detail.total)
  const difference = due - (orderValue + wallet + deposit)

  const cancelled = cancelledScope(detail)
  const merchantAdjustment = cents(detail.merchantAdjustmentAmount)
  const merchantDue = contract ? cents(contract.storeDue) : 0
  const money = (value) => (value === 0 ? 0 : value / 100)

  return {
    cancelled,
    customer: {
      products: money(products),
      discount: money(discount),
      progressiveDiscount: money(progressiveDiscount),
      adjustment: money(adjustment),
      deliveryFee: money(deliveryFee),
      orderValue: money(orderValue),
      wallet: money(wallet),
      deposit: money(deposit),
      difference: money(difference),
      due: money(due),
    },
    merchant: contract
      ? {
          products: money(cents(contract.storeSubtotal)),
          fee: money(-cents(contract.merchantFee)),
          adjustment: money(merchantAdjustment),
          due: money(merchantDue),
        }
      : null,
    taswouk:
      contract && cancelled === 'none'
        ? {
            collected: money(due),
            paid: money(-merchantDue),
            left: money(due - merchantDue),
            terms: [
              // Whoever pays the fee: the customer's markup or the merchant's deduction.
              { key: 'fee', amount: products - cents(contract.storeSubtotal) + cents(contract.merchantFee) },
              { key: 'deliveryFee', amount: deliveryFee },
              { key: 'adjustment', amount: adjustment - merchantAdjustment },
              { key: 'discount', amount: discount + progressiveDiscount },
              { key: 'wallet', amount: wallet },
              { key: 'deposit', amount: deposit },
              { key: 'difference', amount: difference },
            ]
              .filter((term) => term.amount !== 0)
              .map((term) => ({ key: term.key, amount: money(term.amount) })),
          }
        : null,
  }
}
