/**
 * Central TanStack Query keys — use with `queryClient.invalidateQueries`.
 * Keep list/detail keys predictable so mutations can refresh related lists.
 */

export const queryKeys = {
  stores: {
    all: () => ['stores'],
    detail: (id) => ['stores', 'detail', String(id)],
  },
  products: {
    root: ['products'],
    list: (params) => ['products', 'list', params ?? {}],
    detail: (id) => ['products', 'detail', String(id)],
    variants: (productId) => ['products', 'variants', String(productId)],
  },
  moderationQueue: {
    root: ['moderationQueue'],
    queue: (params) => ['moderationQueue', 'queue', params ?? {}],
    detail: (id) => ['moderationQueue', 'detail', String(id)],
    pendingCount: () => ['moderationQueue', 'pendingCount'],
  },
  orders: {
    all: () => ['orders'],
    // Under 'orders' so any order change that refreshes the list refreshes the badge too.
    pending: () => ['orders', 'pending'],
    // Under 'orders': an order that changes may leave the drivers' offers.
    openOffers: () => ['orders', 'openOffers'],
    detail: (id, orderType) => ['orders', 'detail', String(id ?? ''), String(orderType ?? '')],
    supplierSources: (id) => ['orders', 'supplierSources', String(id ?? '')],
    addable: (id, params) => ['orders', 'addable', String(id ?? ''), params ?? {}],
    deposits: (id) => ['orders', 'deposits', String(id ?? '')],
    customer: (id) => ['orders', 'customer', String(id ?? '')],
    // Under 'orders': cancelling an order or recording a deposit moves the wallet too.
    customerWallet: (id) => ['orders', 'customerWallet', String(id ?? '')],
    activeCustomers: (params) => ['orders', 'activeCustomers', params ?? {}],
    topStores: (params) => ['orders', 'topStores', params ?? {}],
  },
  signupCodes: (params) => ['signupCodes', params ?? {}],
  usageReport: (params) => ['usageReport', params ?? {}],
  orderChangeNotes: {
    root: ['orderChangeNotes'],
    order: (orderId) => ['orderChangeNotes', 'order', String(orderId ?? '')],
    list: (filters) => ['orderChangeNotes', 'list', filters ?? {}],
    stores: () => ['orderChangeNotes', 'stores'],
  },
  finance: {
    entries: () => ['finance', 'entries'],
    awaitingCost: (scope) => ['finance', 'awaitingCost', scope],
    drivers: () => ['finance', 'drivers'],
  },
  deliveryRuns: {
    root: ['deliveryRuns'],
    list: (day) => ['deliveryRuns', 'list', String(day ?? '')],
    detail: (id) => ['deliveryRuns', 'detail', String(id ?? '')],
    candidates: () => ['deliveryRuns', 'candidates'],
  },
  externalInvoices: {
    root: ['externalInvoices'],
    pending: () => ['externalInvoices', 'pending'],
    batches: () => ['externalInvoices', 'batches'],
    detail: (orderId) => ['externalInvoices', 'detail', String(orderId ?? '')],
  },
  categories: {
    all: () => ['categories'],
    subcategories: () => ['categories', 'subcategories'],
    combined: () => ['categories', 'combined'],
  },
  auth: {
    profile: () => ['auth', 'profile'],
  },
  sellers: {
    all: () => ['sellers'],
    detail: (id) => ['sellers', 'detail', String(id)],
  },
  coupons: {
    all: () => ['coupons'],
  },
  progressiveCoupons: {
    all: () => ['progressiveCoupons'],
    stats: (id) => ['progressiveCoupons', 'stats', String(id)],
  },
  banners: {
    all: () => ['banners'],
    placements: () => ['banners', 'placements'],
  },
  contactChannels: {
    all: () => ['contactChannels'],
  },
  pointsSettings: {
    all: () => ['pointsSettings'],
  },
  referrals: {
    all: () => ['referrals'],
    settings: () => ['referrals', 'settings'],
    list: (params) => ['referrals', 'list', params],
  },
  merchants: {
    all: () => ['merchants'],
    meta: () => ['merchants', 'meta'],
    list: (params) => ['merchants', 'list', params ?? {}],
    detail: (id) => ['merchants', 'detail', String(id ?? '')],
  },
  exchangeRateSettings: {
    all: () => ['exchangeRateSettings'],
  },
  adminUsers: {
    all: () => ['adminUsers'],
    // `page`/`pageSize` are optional so existing callers that just want "all of this
    // role" (dropdowns) keep their original cache key; paginated table views pass them.
    byRole: (role, page, pageSize) =>
      page == null
        ? ['adminUsers', 'role', String(role)]
        : ['adminUsers', 'role', String(role), 'page', page, pageSize],
  },
  drivers: {
    all: () => ['drivers'],
    live: () => ['drivers', 'live'],
    profile: (id) => ['drivers', 'profile', String(id ?? '')],
    route: (assignmentId) => ['drivers', 'route', String(assignmentId)],
  },
  notifications: {
    all: () => ['notifications', 'log'],
    unreadCount: () => ['notifications', 'unread-count'],
  },
  malls: {
    all: () => ['malls'],
    detail: (id) => ['malls', 'detail', String(id)],
    products: (mallId, params) => ['malls', 'products', String(mallId), params ?? {}],
  },
  mallCategories: {
    all: () => ['mallCategories'],
  },
  externalShops: {
    all: () => ['externalShops'],
    detail: (id) => ['externalShops', 'detail', String(id)],
  },
  features: {
    all: () => ['features'],
  },
}
