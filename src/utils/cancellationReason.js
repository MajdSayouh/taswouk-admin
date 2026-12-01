// Why the customer cancelled their order. The backend sends it to the admin only, and only for a
// cancellation the customer made — a store's or an admin's carries none.

/** @param {unknown} value */
export function normalizeCancellationReason(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * The reasons on one order as the dashboard shows it. A cart split across sellers is cancelled
 * part by part, so each part may carry its own; the app sends the same text for all of them when
 * the customer cancels the whole cart, and that text is listed once.
 *
 * @param {{
 *   cancellationReason?: string
 *   parts?: { sellerName?: string, cancellationReason?: string }[]
 * } | null | undefined} order
 * @returns {{ reason: string, sellers: string[] }[]} `sellers` is empty when the reason covers the
 *   whole order and naming them would add nothing.
 */
export function cancellationReasons(order) {
  if (!order) return []
  const parts = Array.isArray(order.parts) ? order.parts : []
  // A single row (`?split=true`) carries its reason on the order itself.
  if (parts.length === 0) {
    return order.cancellationReason ? [{ reason: order.cancellationReason, sellers: [] }] : []
  }

  const sellersByReason = new Map()
  for (const part of parts) {
    if (!part.cancellationReason) continue
    const sellers = sellersByReason.get(part.cancellationReason) ?? []
    sellersByReason.set(part.cancellationReason, [...sellers, part.sellerName || '—'])
  }
  return [...sellersByReason].map(([reason, sellers]) => ({
    reason,
    sellers: sellers.length === parts.length ? [] : sellers,
  }))
}
