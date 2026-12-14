// The driver the API sends with an order, when it does. The order schema has no driver field
// today; the backend was asked for one (owner, 2026-12-14), so whichever of these arrives is read.
// Sellers cannot load the driver list (admin only), so a name has to come with the order itself.

/** @param {...unknown} values */
function firstText(...values) {
  for (const v of values) {
    const s = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''
    if (s) return s
  }
  return null
}

/**
 * @param {unknown} raw — an order as the API sends it
 * @returns {{ id: string | null, name: string | null, phone: string | null }}
 */
export function orderDriverFromApi(raw) {
  if (!raw || typeof raw !== 'object') return { id: null, name: null, phone: null }
  const r = /** @type {Record<string, any>} */ (raw)
  const nested = r.delivery_user && typeof r.delivery_user === 'object' ? r.delivery_user : null
  const fullName = nested ? [nested.first_name, nested.last_name].filter(Boolean).join(' ') : ''
  return {
    id: firstText(r.delivery_user_id, r.deliveryUserId, r.driver_id, nested?.id, r.assignment?.delivery_user_id),
    name: firstText(r.delivery_user_name, r.driver_name, nested?.name, nested?.full_name, fullName),
    phone: firstText(r.delivery_user_phone, r.driver_phone, nested?.phone, nested?.phone_number),
  }
}
