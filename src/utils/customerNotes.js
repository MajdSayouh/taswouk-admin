// What the customer wrote or chose at checkout, as the backend sends it on every order
// (`Order.note`, `Order.delivery_instruction`, `OrderItem.note`). The app collected all three,
// but the dashboard never showed them, so the staff preparing an order could not read them.

// The customer app's own codes for «إذا نقص صنف» (`orders.models.DeliveryInstruction`).
export const DELIVERY_INSTRUCTIONS = ['cancel_item_and_proceed', 'replace_with_similar', 'contact_me']

/**
 * A note or a missing-item code from the customer: trimmed, '' when they said nothing. A code this
 * dashboard does not know yet is kept as sent, so it is still shown.
 * @param {unknown} value
 */
export function normalizeCustomerNote(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * Everything the customer said about one order, for «ملاحظات العميل». A cart split across stores
 * carries the same order note and choice on every part, so the order's own are enough; item notes
 * come from the lines (restaurant items only, on the backend's side).
 *
 * @param {{
 *   note?: string
 *   deliveryInstruction?: string
 *   items?: { key: string, productName?: string, note?: string }[]
 * } | null | undefined} order
 * @returns {{
 *   note: string
 *   deliveryInstruction: string
 *   items: { key: string, productName: string, note: string }[]
 *   any: boolean
 * }}
 */
export function customerNotes(order) {
  const note = normalizeCustomerNote(order?.note)
  const deliveryInstruction = normalizeCustomerNote(order?.deliveryInstruction)
  const items = (Array.isArray(order?.items) ? order.items : [])
    .map((item) => ({
      key: String(item?.key ?? ''),
      productName: String(item?.productName ?? '').trim(),
      note: normalizeCustomerNote(item?.note),
    }))
    .filter((item) => item.note)
  return { note, deliveryInstruction, items, any: Boolean(note || deliveryInstruction || items.length) }
}
