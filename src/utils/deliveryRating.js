/**
 * «تقييم التوصيل» (owner, 2026-12-29): the customer's stars for how one part of an order arrived.
 */

/**
 * @param {any} raw — the API's `delivery_rating`
 * @returns {{ rating: number, comment: string } | null} null until the customer rates
 */
export function mapDeliveryRating(raw) {
  const rating = Number(raw?.rating)
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return null
  return { rating, comment: String(raw.comment ?? '').trim() }
}

/**
 * Each rated part of an order. The store is named only when the order has several.
 *
 * @param {ReturnType<typeof import('./orderDetail.js').normalizeOrderDetail> | null | undefined} detail
 * @returns {{ key: string, sellerName: string, rating: number, comment: string }[]}
 */
export function orderDeliveryRatings(detail) {
  const parts = detail?.parts ?? []
  // A single row (`?split=true`) carries its own.
  if (parts.length === 0) {
    return detail?.deliveryRating ? [{ key: 'order', sellerName: '', ...detail.deliveryRating }] : []
  }
  return parts
    .filter((part) => part.deliveryRating)
    .map((part) => ({
      // Store and mall order ids are separate sequences.
      key: `${part.orderType}:${part.orderId}`,
      sellerName: parts.length > 1 ? part.sellerName : '',
      ...part.deliveryRating,
    }))
}
