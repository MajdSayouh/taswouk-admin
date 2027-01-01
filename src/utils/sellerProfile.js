/** «صفحة التاجر» — pure helpers behind a merchant's page and the links to it. */

/**
 * The merchant's page, or null when the id names no account.
 * @param {unknown} id
 */
export function sellerPath(id) {
  const n = Number(id)
  return id !== '' && Number.isSafeInteger(n) && n > 0 ? `/sellers/${n}` : null
}

/** @param {any} raw */
function figures(raw) {
  return {
    ordersCount: Number(raw?.orders_count ?? 0),
    deliveredCount: Number(raw?.delivered_count ?? 0),
    openCount: Number(raw?.open_count ?? 0),
    cancelledCount: Number(raw?.cancelled_count ?? 0),
    // What was delivered alone, without the delivery fee.
    salesAmount: Number(raw?.sales_amount ?? 0),
    lastOrderAt: raw?.last_order_at ?? null,
    productsCount: Number(raw?.products_count ?? 0),
    activeProductsCount: Number(raw?.active_products_count ?? 0),
  }
}

/** @param {any} raw */
export function mapSellerProfile(raw) {
  const firstName = String(raw?.first_name ?? '').trim()
  const lastName = String(raw?.last_name ?? '').trim()
  return {
    id: raw?.id,
    firstName,
    lastName,
    name: [firstName, lastName].filter(Boolean).join(' '),
    phone: raw?.phone ?? '',
    email: raw?.email ?? '',
    governorate: raw?.governorate ?? '',
    residence: raw?.residence ?? '',
    isActive: Boolean(raw?.is_active),
    isVerified: Boolean(raw?.is_verified),
    isDeleted: Boolean(raw?.is_deleted),
    joinedAt: raw?.joined_at ?? null,
    ...figures(raw),
    stores: (raw?.stores ?? []).map((s) => ({
      // Stores and old malls number themselves apart.
      key: `${s.kind}:${s.id}`,
      id: s.id,
      kind: String(s.kind),
      name: s.name ?? '',
      storeType: s.store_type ?? '',
      isActive: Boolean(s.is_active),
      ...figures(s),
    })),
  }
}
