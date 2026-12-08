// Why an admin cancelled an order. The backend refuses an admin's cancel without one: a status
// change to cancelled, a store dropped from a cart, or removing a row's last lines.

/** The backend's limit on the reason, after trimming. */
export const CANCEL_REASON_MAX_LENGTH = 500

/** @param {unknown} value */
export function cleanCancelReason(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/** @param {unknown} value */
export function isCancelReasonValid(value) {
  const reason = cleanCancelReason(value)
  return reason.length > 0 && reason.length <= CANCEL_REASON_MAX_LENGTH
}

/**
 * The store rows that removing `removing` would empty, and so cancel. Each line sits on its
 * store row (`orderId`); a row with nothing left on it is cancelled by the backend.
 *
 * @param {{ key: string, orderId?: number | string | null }[]} allItems - every line of the order
 * @param {{ key: string, orderId?: number | string | null }[]} removing - the lines to take off
 * @returns {string[]} the emptied rows' ids
 */
export function rowsEmptiedByRemoval(allItems, removing) {
  const removingKeys = new Set(removing.map((item) => item.key))
  const rows = new Set(removing.filter((item) => item.orderId != null).map((item) => String(item.orderId)))
  return [...rows].filter((row) =>
    allItems
      .filter((item) => item.orderId != null && String(item.orderId) === row)
      .every((item) => removingKeys.has(item.key)),
  )
}
