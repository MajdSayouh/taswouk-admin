// The admin user lists of the accounts API: how a page is asked for, and the counts per role.

/** Every role an account can have (accounts.UserRole), in the order the home chart shows them. */
export const USER_ROLES = ['ADMIN', 'SELLER', 'CUSTOMER', 'DELIVERY', 'MOLL']

/**
 * Query of one page of GET /api/accounts/admin/users(/role/{role}). The size is `limit`; any other
 * name is ignored, and the server's own 100 then leaves gaps between the pages shown.
 * @param {{ page?: number, pageSize?: number, search?: string }} [options]
 */
export function userListParams({ page, pageSize, search } = {}) {
  const term = String(search ?? '').trim()
  return {
    ...(page != null ? { page } : {}),
    ...(pageSize != null ? { limit: pageSize } : {}),
    ...(term ? { search: term } : {}),
  }
}

/**
 * Rows of «الحسابات حسب الدور», from each role's own total. An account may hold two roles (a customer
 * who opened a store), so they can add up to more than the accounts.
 * @param {{ role: string, count: unknown }[]} totals
 * @returns {{ key: string, count: number }[]} roles nobody has left out
 */
export function roleCountRows(totals) {
  return totals
    .map(({ role, count }) => ({ key: String(role).toLowerCase(), count: Number(count) || 0 }))
    .filter((row) => row.count > 0)
}

/**
 * Who placed an order, to count buyers once each: two people may share a name.
 * @param {{ id?: unknown, customerId?: unknown, customerPhone?: unknown, customerName?: unknown }} order
 * @returns {string}
 */
export function buyerKey(order) {
  for (const [kind, value] of [
    ['id', order?.customerId],
    ['phone', order?.customerPhone],
    ['name', order?.customerName],
  ]) {
    const text = String(value ?? '').trim()
    if (text && text !== '—') return `${kind}:${text}`
  }
  return `order:${String(order?.id ?? '')}`
}
