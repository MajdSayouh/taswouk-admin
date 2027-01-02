import {
  AccountBookOutlined,
  AppstoreOutlined,
  BellOutlined,
  BankOutlined,
  BarChartOutlined,
  DashboardOutlined,
  DiffOutlined,
  EnvironmentOutlined,
  FileDoneOutlined,
  FolderOutlined,
  CarOutlined,
  CarryOutOutlined,
  CoffeeOutlined,
  ContactsOutlined,
  CrownOutlined,
  GlobalOutlined,
  GiftOutlined,
  MedicineBoxOutlined,
  MessageOutlined,
  PictureOutlined,
  RiseOutlined,
  RocketOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  ShopOutlined,
  ShoppingOutlined,
  SolutionOutlined,
  SwapOutlined,
  PhoneOutlined,
  TagOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  UserAddOutlined,
  UserOutlined,
  UsergroupAddOutlined,
} from '@ant-design/icons'
import { isAdminRole } from '../store/authStore.js'

/**
 * @typedef {Object} NavItemDef
 * @property {string} key — stable id for React keys
 * @property {string} to
 * @property {'exact' | 'prefix' | 'record'} match
 * @property {string} labelKey — i18n key under common namespace
 * @property {import('react').ComponentType<{ className?: string }>} Icon
 */

/**
 * @typedef {Object} NavGroupDef
 * @property {string} key
 * @property {string | null} labelKey — i18n key under common namespace; null = no heading
 * @property {NavItemDef[]} items
 */

/** Every page in the menu, by key. Routes that exist in the app today (no dead links). */
const ITEMS = /** @type {Record<string, NavItemDef>} */ ({
  dashboard: { key: 'dashboard', to: '/home', match: 'exact', labelKey: 'nav.dashboard', Icon: DashboardOutlined },
  orders: { key: 'orders', to: '/orders', match: 'exact', labelKey: 'nav.orders', Icon: ShoppingOutlined },
  /** Admin-only (the API is): «تغييرات طلبات المتاجر السورية» (owner, 2026-12-03). */
  orderChanges: { key: 'orderChanges', to: '/order-changes', match: 'exact', labelKey: 'nav.orderChanges', Icon: DiffOutlined },
  externalInvoices: { key: 'externalInvoices', to: '/external-invoices', match: 'exact', labelKey: 'nav.externalInvoices', Icon: FileDoneOutlined },
  drivers: { key: 'drivers', to: '/drivers', match: 'record', labelKey: 'nav.drivers', Icon: CarOutlined },
  /** Admin-only (the API is). */
  liveDrivers: { key: 'liveDrivers', to: '/drivers/live', match: 'exact', labelKey: 'nav.liveDrivers', Icon: EnvironmentOutlined },
  /** Admin-only (the API is): «جداول تسليم الطلبات» for local orders. */
  deliveryRuns: { key: 'deliveryRuns', to: '/delivery-runs', match: 'exact', labelKey: 'nav.deliveryRuns', Icon: CarryOutOutlined },
  products: { key: 'products', to: '/products', match: 'prefix', labelKey: 'nav.products', Icon: AppstoreOutlined },
  moderation: { key: 'moderation', to: '/moderation', match: 'prefix', labelKey: 'nav.moderation', Icon: SafetyCertificateOutlined },
  /** Admin-only (the API is): products customers asked for after an empty search (owner, 2027-01-01). */
  productRequests: { key: 'productRequests', to: '/product-requests', match: 'exact', labelKey: 'nav.productRequests', Icon: SearchOutlined },
  categories: { key: 'categories', to: '/categories', match: 'prefix', labelKey: 'nav.categories', Icon: FolderOutlined },
  mallCategories: { key: 'mallCategories', to: '/mall-categories', match: 'prefix', labelKey: 'nav.mallCategories', Icon: FolderOutlined },
  stores: { key: 'stores', to: '/stores', match: 'prefix', labelKey: 'nav.stores', Icon: ShopOutlined },
  restaurants: { key: 'restaurants', to: '/restaurants', match: 'prefix', labelKey: 'nav.restaurants', Icon: CoffeeOutlined },
  pharmacies: { key: 'pharmacies', to: '/pharmacies', match: 'prefix', labelKey: 'nav.pharmacies', Icon: MedicineBoxOutlined },
  malls: { key: 'malls', to: '/malls', match: 'prefix', labelKey: 'nav.malls', Icon: BankOutlined },
  externalShops: { key: 'externalShops', to: '/external-shops', match: 'prefix', labelKey: 'nav.externalShops', Icon: GlobalOutlined },
  merchants: { key: 'merchants', to: '/merchants', match: 'exact', labelKey: 'nav.merchants', Icon: ContactsOutlined },
  /** «إدارة البائعين»: create / edit / delete. `/users/sellers` is the read-only list by role. */
  sellers: { key: 'sellers', to: '/sellers', match: 'prefix', labelKey: 'nav.sellers', Icon: UserAddOutlined },
  coupons: { key: 'coupons', to: '/coupons', match: 'prefix', labelKey: 'nav.coupons', Icon: TagOutlined },
  progressiveCoupons: { key: 'progressiveCoupons', to: '/progressive-coupons', match: 'prefix', labelKey: 'nav.progressiveCoupons', Icon: RiseOutlined },
  banners: { key: 'banners', to: '/banners', match: 'exact', labelKey: 'nav.banners', Icon: PictureOutlined },
  notifications: { key: 'notifications', to: '/notifications', match: 'prefix', labelKey: 'nav.notifications', Icon: BellOutlined },
  points: { key: 'points', to: '/points', match: 'exact', labelKey: 'nav.points', Icon: GiftOutlined },
  referrals: { key: 'referrals', to: '/referrals', match: 'exact', labelKey: 'nav.referrals', Icon: UsergroupAddOutlined },
  usersCustomers: { key: 'usersCustomers', to: '/users/customers', match: 'prefix', labelKey: 'nav.usersCustomers', Icon: TeamOutlined },
  usersActiveCustomers: { key: 'usersActiveCustomers', to: '/users/active-customers', match: 'exact', labelKey: 'nav.usersActiveCustomers', Icon: ThunderboltOutlined },
  /** Admin-only (the API is): signups whose SMS code did not arrive (owner, 2026-12-19). */
  signupCodes: { key: 'signupCodes', to: '/users/signup-codes', match: 'exact', labelKey: 'nav.signupCodes', Icon: MessageOutlined },
  /** Admin-only (the API is): what people open and press in the app (owner, 2026-12-20). */
  usageReport: { key: 'usageReport', to: '/users/behavior', match: 'exact', labelKey: 'nav.usageReport', Icon: BarChartOutlined },
  /** «حسابات البائعين»: view only. */
  usersSellers: { key: 'usersSellers', to: '/users/sellers', match: 'exact', labelKey: 'nav.usersSellers', Icon: SolutionOutlined },
  usersDelivery: { key: 'usersDelivery', to: '/users/delivery', match: 'exact', labelKey: 'nav.usersDelivery', Icon: RocketOutlined },
  usersAdmins: { key: 'usersAdmins', to: '/users/admins', match: 'exact', labelKey: 'nav.usersAdmins', Icon: CrownOutlined },
  finance: { key: 'finance', to: '/finance', match: 'exact', labelKey: 'nav.finance', Icon: AccountBookOutlined },
  exchangeRate: { key: 'exchangeRate', to: '/exchange-rate', match: 'exact', labelKey: 'nav.exchangeRate', Icon: SwapOutlined },
  contactChannels: { key: 'contactChannels', to: '/contact-channels', match: 'exact', labelKey: 'nav.contactChannels', Icon: PhoneOutlined },
  profile: { key: 'profile', to: '/profile', match: 'exact', labelKey: 'nav.profile', Icon: UserOutlined },
})

/** Admin menu, by group (owner, 2026-12-14). Keys refer to ITEMS. */
const ADMIN_GROUPS = [
  { key: 'main', labelKey: null, items: ['dashboard'] },
  {
    key: 'ordersDelivery',
    labelKey: 'nav.groups.ordersDelivery',
    items: ['orders', 'orderChanges', 'externalInvoices', 'drivers', 'liveDrivers', 'deliveryRuns'],
  },
  { key: 'catalog', labelKey: 'nav.groups.catalog', items: ['products', 'moderation', 'productRequests', 'categories', 'mallCategories'] },
  {
    key: 'storesPartners',
    labelKey: 'nav.groups.storesPartners',
    items: ['stores', 'restaurants', 'pharmacies', 'malls', 'externalShops', 'merchants', 'sellers'],
  },
  {
    key: 'marketing',
    labelKey: 'nav.groups.marketing',
    items: ['coupons', 'progressiveCoupons', 'banners', 'notifications', 'points', 'referrals'],
  },
  {
    key: 'users',
    labelKey: 'nav.groups.users',
    items: ['usersCustomers', 'usersActiveCustomers', 'usageReport', 'signupCodes', 'usersSellers', 'usersDelivery', 'usersAdmins'],
  },
  {
    key: 'financeSettings',
    labelKey: 'nav.groups.financeSettings',
    items: ['finance', 'exchangeRate', 'contactChannels', 'profile'],
  },
]

/**
 * Sellers have a short menu: one group, no heading. Only what the API lets them use: drivers and
 * coupons are the platform's.
 */
const SELLER_ITEMS = ['dashboard', 'orders', 'products', 'categories', 'stores', 'profile']

/**
 * Mall categories stay in the categories page after cut-over; the mall list
 * remains available as a store-type-filtered view.
 */
const LEGACY_MALL_NAV_KEYS = new Set(['mallCategories'])

/** Groups that start open on a first visit, besides the one holding the current page. */
export const DEFAULT_OPEN_NAV_GROUPS = new Set(['ordersDelivery'])

/**
 * @param {{ role?: string } | null | undefined} user
 * @param {{ mallCutover?: boolean }} [options] — from GET /api/features
 * @returns {NavGroupDef[]}
 */
export function getDashboardNavGroups(user, options = {}) {
  if (user && isAdminRole(user.role)) {
    const hidden = options.mallCutover ? LEGACY_MALL_NAV_KEYS : new Set()
    return ADMIN_GROUPS.map((group) => ({
      key: group.key,
      labelKey: group.labelKey,
      items: group.items.filter((key) => !hidden.has(key)).map((key) => ITEMS[key]),
    })).filter((group) => group.items.length > 0)
  }
  return [{ key: 'main', labelKey: null, items: SELLER_ITEMS.map((key) => ITEMS[key]) }]
}

/**
 * The same menu as one flat list (group order).
 * @param {{ role?: string } | null | undefined} user
 * @param {{ mallCutover?: boolean }} [options] — from GET /api/features
 * @returns {NavItemDef[]}
 */
export function getDashboardNavItems(user, options = {}) {
  return getDashboardNavGroups(user, options).flatMap((group) => group.items)
}

/**
 * @param {string} pathname
 * @param {string} to
 * @param {'exact' | 'prefix' | 'record'} match — `record`: the list and one record's page
 *   (/drivers/12), not a page of its own beside it (/drivers/live)
 */
export function isNavActive(pathname, to, match) {
  if (match === 'prefix') {
    return pathname === to || pathname.startsWith(`${to}/`)
  }
  if (match === 'record') {
    return pathname === to || (pathname.startsWith(`${to}/`) && /^\d+$/.test(pathname.slice(to.length + 1)))
  }
  return pathname === to
}

/**
 * Key of the group holding the current page, or null.
 * @param {NavGroupDef[]} groups
 * @param {string} pathname
 */
export function findActiveGroupKey(groups, pathname) {
  const group = groups.find((g) => g.items.some((item) => isNavActive(pathname, item.to, item.match)))
  return group ? group.key : null
}

/**
 * Sum of the badge counts of a group's items (shown on a folded group's heading).
 * @param {NavGroupDef} group
 * @param {Record<string, number>} counts — by item key
 */
export function groupBadgeCount(group, counts) {
  return group.items.reduce((sum, item) => {
    const n = Number(counts[item.key])
    return Number.isFinite(n) && n > 0 ? sum + n : sum
  }, 0)
}

/**
 * Lower-cases and folds the Arabic spellings people mix up, so «اداره» finds «إدارة».
 * @param {unknown} text
 */
export function normalizeNavSearch(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '') // tashkeel and tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
}

/** «الطلبات» → «طلبات», so «طلب» and «الطلب» both rank «الطلبات» first. */
const withoutArticle = (text) => (text.startsWith('ال') && text.length > 3 ? text.slice(2) : text)

/**
 * @param {string[]} labels — normalized
 * @param {string[]} tokens — normalized query words
 * @returns {number} -1 = no match, 0 = a name starts with the query, 1 = matches elsewhere
 */
function matchRank(labels, tokens) {
  const all = labels.join(' ')
  if (!tokens.every((token) => all.includes(token))) return -1
  const query = withoutArticle(tokens.join(' '))
  return labels.some((label) => withoutArticle(label).startsWith(query)) ? 0 : 1
}

/**
 * Pages whose name matches the query, best first, then in menu order.
 * An empty query returns every page in menu order.
 * @param {NavGroupDef[]} groups
 * @param {string} query
 * @param {(labelKey: string) => string[]} labelsFor — the page's name in every language
 * @returns {{ item: NavItemDef, group: NavGroupDef }[]}
 */
export function searchNavItems(groups, query, labelsFor) {
  const tokens = normalizeNavSearch(query).split(' ').filter(Boolean)
  const rows = groups.flatMap((group) => group.items.map((item) => ({ item, group })))
  if (tokens.length === 0) return rows
  return rows
    .map((row, index) => ({
      row,
      index,
      rank: matchRank(labelsFor(row.item.labelKey).map(normalizeNavSearch), tokens),
    }))
    .filter((r) => r.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((r) => r.row)
}

/**
 * The menu cut down to the pages matching the query, groups kept in order, empty ones dropped.
 * @param {NavGroupDef[]} groups
 * @param {string} query
 * @param {(labelKey: string) => string[]} labelsFor
 * @returns {NavGroupDef[]}
 */
export function filterNavGroups(groups, query, labelsFor) {
  const matching = new Set(searchNavItems(groups, query, labelsFor).map((r) => r.item.key))
  return groups
    .map((group) => ({ ...group, items: group.items.filter((item) => matching.has(item.key)) }))
    .filter((group) => group.items.length > 0)
}
