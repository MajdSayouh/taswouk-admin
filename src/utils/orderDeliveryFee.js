// «قيمة التوصيل» (owner, 2026-12-12): what the customer pays for delivery on one store row.
//
// Taswouk kept none, so the customer's side read «توصيل مجاني». The admin writes it here before
// the order is delivered (0 until then); it is added to what the customer pays and the driver
// collects, which the driver sees only inside «اقبض من الزبون», and the merchant never sees.
// Taswouk counts it as delivery income, so it is not entered again in the finance ledger.
//
// Backend: PATCH /api/orders/{order_id}/delivery-fee `{ delivery_fee }`, where `order_id` is the
// store row (`stores[].order_id`). Each part carries `delivery_fee` and, for the admin,
// `delivery_fee_editable` (pending to out for delivery, local stores only).

/** The local sections, as Taswouk's finance counts them: the ones a delivery fee is written on. */
export const LOCAL_STORE_TYPES = new Set(['syrian', 'pharmacy', 'restaurant', 'mall'])

/**
 * The free delivery zone in Homs (owner, 2026-12-26), as the backend read the order's address:
 * `inside` (delivery is always free, so no fee is written), `outside` (the customer was told it
 * costs extra and an admin writes the fee), or null (a global order, no usable location, or a
 * merchant viewer).
 * @param {unknown} value
 * @returns {'inside' | 'outside' | null}
 */
export function normalizeDeliveryZone(value) {
  return value === 'inside' || value === 'outside' ? value : null
}

/** @param {unknown} value */
function toNumber(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/** @param {number} value */
function cents(value) {
  return Math.round(Number(value) * 100)
}

/**
 * @typedef {{
 *   orderId: number, storeName: string, status: string, fee: number, total: number, canEdit: boolean
 * }} DeliveryFeePart
 */

/**
 * The store parts whose delivery fee the admin reads: a store row with its own id whose fee the
 * server sent. Shown when the fee is set, when it can still be written, or for a local store (a
 * delivered local order with none reads 0, not a gap). `canEdit` is the server's own answer.
 *
 * @param {ReturnType<typeof import('./orderDetail.js').normalizeOrderDetail> | null | undefined} detail
 * @param {{ isAdmin: boolean }} viewer
 * @returns {DeliveryFeePart[]}
 */
export function deliveryFeeParts(detail, { isAdmin }) {
  if (!isAdmin || !detail || detail.isMock) return []
  const items = Array.isArray(detail.items) ? detail.items : []
  const declared = Array.isArray(detail.parts) ? detail.parts : []
  const parts =
    declared.length > 0
      ? declared
      : [
          {
            orderId: items.find((item) => item.orderId != null)?.orderId ?? detail.id ?? null,
            orderType: detail.orderType,
            sellerName: detail.storeName ?? '',
            storeType: detail.storeType ?? '',
            status: detail.status,
            total: detail.total,
            deliveryFee: detail.deliveryFee ?? null,
            deliveryFeeEditable: detail.deliveryFeeEditable ?? false,
          },
        ]

  return parts
    .filter((part) => (part.orderType ?? 'store') === 'store' && part.orderId != null)
    .map((part) => ({
      orderId: Number(part.orderId),
      storeName: String(part.sellerName ?? ''),
      status: String(part.status ?? ''),
      storeType: String(part.storeType ?? ''),
      fee: toNumber(part.deliveryFee),
      total: toNumber(part.total) ?? 0,
      canEdit: Boolean(part.deliveryFeeEditable),
    }))
    .filter((part) => part.fee != null && (part.fee > 0 || part.canEdit || LOCAL_STORE_TYPES.has(part.storeType)))
    .map(({ storeType: _storeType, fee, ...part }) => ({ ...part, fee: /** @type {number} */ (fee) }))
}

/**
 * Why a typed fee cannot be sent: `required`, `negative`, `precision` (more than 2 decimals),
 * or null. 0 is a fee: it takes a written one back off.
 * @param {unknown} value
 */
export function deliveryFeeProblem(value) {
  const n = toNumber(value)
  if (n == null) return 'required'
  if (n < 0) return 'negative'
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return 'precision'
  return null
}

/**
 * What the customer would owe on the row with `nextFee` in place of `currentFee`: the row's
 * total moves by the difference, never below 0 (a deposit above it goes back to the wallet).
 * @param {number} total - the row's `total_amount`, the current fee inside it
 * @param {number} currentFee
 * @param {number} nextFee
 */
export function dueWithFee(total, currentFee, nextFee) {
  return Math.max(0, cents(total) - cents(currentFee) + cents(nextFee)) / 100
}
