/** «مطالبة بالمنتج» — pure helpers behind the page of products customers asked for. */

export const PRODUCT_REQUEST_STATUSES = ['new', 'added', 'dismissed']
export const PRODUCT_REQUEST_COLORS = { new: 'orange', added: 'green', dismissed: 'default' }

/** @param {{ status?: string, search?: string, page?: number, pageSize?: number }} filters */
export function buildProductRequestParams({ status, search, page = 1, pageSize = 20 } = {}) {
  const words = String(search ?? '').trim()
  return {
    page,
    page_size: pageSize,
    ...(PRODUCT_REQUEST_STATUSES.includes(String(status)) ? { status } : {}),
    ...(words ? { search: words } : {}),
  }
}

/** @param {any} raw */
export function mapProductRequestsPage(raw) {
  return {
    count: Number(raw?.count ?? 0),
    newCount: Number(raw?.new_count ?? 0),
    items: (Array.isArray(raw?.items) ? raw.items : []).map((r) => {
      const text = String(r.text ?? '')
      const searched = String(r.search_query ?? '')
      return {
        id: r.id,
        text,
        // Said once when the customer sent the search as it was.
        searchQuery: searched.toLowerCase() === text.toLowerCase() ? '' : searched,
        status: String(r.status ?? 'new'),
        createdAt: r.created_at ?? null,
        customerId: r.customer?.id ?? null,
        customerName: r.customer?.name || r.customer?.phone || '',
        phone: r.customer?.phone ?? '',
        handledAt: r.handled_at ?? null,
        handledBy: r.handled_by ?? '',
      }
    }),
  }
}
