// «رسم الاشتراك» on the order detail: each store's fee percent and who paid it, what each merchant
// is owed, and Taswouk's take from the fee. The backend sends these to the admin only.
//
// It is also the order's e-invoice as the admin reads it (backend `orders.invoice`): each store's
// due is what the driver pays that merchant at pickup — their full prices, less the fee when the
// merchant pays it; coupons and the wallet are Taswouk's cost — and the order total is what the
// driver takes from the customer. A «مبلغ إضافي» given to the merchant (owner, 2026-12-13) is part
// of their due: the driver pays it with the rest.

/**
 * @param {ReturnType<typeof import('./orderDetail.js').normalizeOrderDetail> | null | undefined} detail
 * @returns {{
 *   stores: {
 *     key: string, name: string, percent: number, feeMode: 'customer' | 'merchant',
 *     merchantFee: number, storeTotal: number | null,
 *   }[]
 *   storeSubtotal: number
 *   merchantFee: number
 *   storeDue: number
 *   amount: number
 * } | null} null when there is nothing to show: not an admin view, or an external-shop order
 *   (priced later by purchase batch, never by a subscription fee).
 */
export function contractBreakdown(detail) {
  if (!detail || detail.isExternal || detail.contractAmount == null) return null

  const feeModeOf = (value) => (value === 'merchant' ? 'merchant' : 'customer')
  // «المستحق للتاجر»: what the driver pays this merchant, their «مبلغ إضافي» included.
  const due = (gross, fee, adjustment) =>
    gross == null ? null : Math.round((gross - fee + (adjustment ?? 0)) * 100) / 100

  // A cart: one percent per store row. A legacy mall row has none and is left out.
  const parts = (detail.parts ?? []).filter((part) => part.contractPercent != null)
  const stores = parts.length
    ? parts.map((part) => ({
        key: String(part.orderId ?? part.sellerName),
        name: part.sellerName,
        percent: part.contractPercent,
        feeMode: feeModeOf(part.feeMode),
        merchantFee: part.merchantFee ?? 0,
        storeTotal: due(part.storeSubtotal, part.merchantFee ?? 0, part.merchantAdjustmentAmount),
      }))
    : // A single row (`?split=true`) carries its percent on the order itself.
      [
        {
          key: String(detail.id),
          name: detail.storeName,
          percent: detail.contractPercent ?? 0,
          feeMode: feeModeOf(detail.feeMode),
          merchantFee: detail.merchantFee ?? 0,
          storeTotal: due(
            detail.storeSubtotal ?? detail.subtotal,
            detail.merchantFee ?? 0,
            detail.merchantAdjustmentAmount,
          ),
        },
      ]

  const storeSubtotal = detail.storeSubtotal ?? detail.subtotal
  const merchantFee = detail.merchantFee ?? 0
  return {
    stores,
    storeSubtotal,
    merchantFee,
    storeDue: due(storeSubtotal, merchantFee, detail.merchantAdjustmentAmount) ?? 0,
    amount: detail.contractAmount,
  }
}
