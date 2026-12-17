// «الأكثر طلباً» (owner, 2026-12-14): quantities ordered per product, worked out once per load of
// the orders list from the lines it already carries (OrderItemOutSchema) — no extra request.
// Kept beside the rows (fetchOrdersList returns { rows, lineStats }), not on them: the rows stay as
// they were, so the orders page refreshes no slower.

/**
 * @typedef {{
 *   key: string,
 *   productId: string | null,
 *   name: string,
 *   storeId: string | null,
 *   storeName: string,
 *   imageUrl: string | null,
 *   quantity: number,
 *   orders: number,
 * }} ProductOrderStat
 */

const idOrNull = (v) => (v == null || String(v).trim() === '' ? null : String(v))

/**
 * Cancelled orders are left out, and so is the cancelled store part of a split cart. A product
 * counts once per order however many lines it has there.
 * @param {unknown[]} orders — orders as the API sends them
 * @returns {ProductOrderStat[]} most ordered first (quantity, then orders, then name)
 */
export function aggregateOrderLines(orders) {
  /** @type {Map<string, ProductOrderStat>} */
  const byKey = new Map()
  /** @type {Map<string, number>} the last order (index) a product was counted in */
  const lastOrder = new Map()
  if (!Array.isArray(orders)) return []

  orders.forEach((raw, orderIndex) => {
    if (!raw || typeof raw !== 'object') return
    const r = /** @type {Record<string, any>} */ (raw)
    if (String(r.status ?? '').toLowerCase() === 'cancelled') return
    if (!Array.isArray(r.items) || r.items.length === 0) return

    let cancelledParts = null
    if (Array.isArray(r.stores)) {
      for (const part of r.stores) {
        if (String(part?.status ?? '').toLowerCase() === 'cancelled' && part.order_id != null) {
          cancelledParts ??= new Set()
          cancelledParts.add(String(part.order_id))
        }
      }
    }

    for (const it of r.items) {
      if (!it || typeof it !== 'object') continue
      const quantity = Number(it.quantity)
      if (!(quantity > 0)) continue
      if (cancelledParts && it.order_id != null && cancelledParts.has(String(it.order_id))) continue
      const productId = idOrNull(it.product_id)
      const name = String(it.product_name ?? '').trim()
      const key = productId != null ? `id:${productId}` : name ? `name:${name}` : null
      if (!key) continue

      let stat = byKey.get(key)
      if (!stat) {
        stat = {
          key,
          productId,
          name,
          storeId: idOrNull(it.store_id),
          storeName: String(it.store_name ?? '').trim(),
          imageUrl: it.product_image_url ? String(it.product_image_url) : null,
          quantity: 0,
          orders: 0,
        }
        byKey.set(key, stat)
      }
      stat.quantity += quantity
      if (lastOrder.get(key) !== orderIndex) {
        stat.orders += 1
        lastOrder.set(key, orderIndex)
      }
      if (!stat.imageUrl && it.product_image_url) stat.imageUrl = String(it.product_image_url)
    }
  })

  return [...byKey.values()].sort(
    (a, b) => b.quantity - a.quantity || b.orders - a.orders || a.name.localeCompare(b.name),
  )
}
