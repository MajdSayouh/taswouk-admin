import {
  AccountBookOutlined,
  AppstoreOutlined,
  BellOutlined,
  BankOutlined,
  DashboardOutlined,
  DiffOutlined,
  EnvironmentOutlined,
  FileDoneOutlined,
  FolderOutlined,
  CarOutlined,
  CarryOutOutlined,
  CoffeeOutlined,
  ContactsOutlined,
  GlobalOutlined,
  GiftOutlined,
  IdcardOutlined,
  MedicineBoxOutlined,
  PictureOutlined,
  RiseOutlined,
  SafetyCertificateOutlined,
  ShopOutlined,
  ShoppingOutlined,
  SwapOutlined,
  PhoneOutlined,
  TagOutlined,
  UserAddOutlined,
  UserOutlined,
  UsergroupAddOutlined,
} from '@ant-design/icons'
import { isAdminRole } from '../store/authStore.js'

/**
 * @typedef {Object} NavItemDef
 * @property {string} key — stable id for React keys
 * @property {string} to
 * @property {'exact' | 'prefix'} match
 * @property {string} labelKey — i18n key under common namespace
 * @property {import('react').ComponentType<{ className?: string }>} Icon
 */

/** Routes that exist in the app today (no dead links). */
const MAIN_NAV = /** @type {NavItemDef[]} */ ([
  {
    key: 'dashboard',
    to: '/home',
    match: 'exact',
    labelKey: 'nav.dashboard',
    Icon: DashboardOutlined,
  },
  {
    key: 'orders',
    to: '/orders',
    match: 'exact',
    labelKey: 'nav.orders',
    Icon: ShoppingOutlined,
  },
  {
    key: 'drivers',
    to: '/drivers',
    match: 'exact',
    labelKey: 'nav.drivers',
    Icon: CarOutlined,
  },
  {
    key: 'products',
    to: '/products',
    match: 'prefix',
    labelKey: 'nav.products',
    Icon: AppstoreOutlined,
  },
  {
    key: 'categories',
    to: '/categories',
    match: 'prefix',
    labelKey: 'nav.categories',
    Icon: FolderOutlined,
  },
  {
    key: 'stores',
    to: '/stores',
    match: 'prefix',
    labelKey: 'nav.stores',
    Icon: ShopOutlined,
  },
  {
    key: 'coupons',
    to: '/coupons',
    match: 'prefix',
    labelKey: 'nav.coupons',
    Icon: TagOutlined,
  },
])

const ADMIN_ONLY_NAV = /** @type {NavItemDef[]} */ ([
  {
    key: 'merchants',
    to: '/merchants',
    match: 'exact',
    labelKey: 'nav.merchants',
    Icon: ContactsOutlined,
  },
  {
    key: 'moderation',
    to: '/moderation',
    match: 'prefix',
    labelKey: 'nav.moderation',
    Icon: SafetyCertificateOutlined,
  },
  {
    key: 'restaurants',
    to: '/restaurants',
    match: 'prefix',
    labelKey: 'nav.restaurants',
    Icon: CoffeeOutlined,
  },
  {
    key: 'pharmacies',
    to: '/pharmacies',
    match: 'prefix',
    labelKey: 'nav.pharmacies',
    Icon: MedicineBoxOutlined,
  },
  {
    key: 'progressiveCoupons',
    to: '/progressive-coupons',
    match: 'prefix',
    labelKey: 'nav.progressiveCoupons',
    Icon: RiseOutlined,
  },
  {
    key: 'banners',
    to: '/banners',
    match: 'exact',
    labelKey: 'nav.banners',
    Icon: PictureOutlined,
  },
  {
    key: 'points',
    to: '/points',
    match: 'exact',
    labelKey: 'nav.points',
    Icon: GiftOutlined,
  },
  {
    key: 'referrals',
    to: '/referrals',
    match: 'exact',
    labelKey: 'nav.referrals',
    Icon: UsergroupAddOutlined,
  },
  {
    key: 'exchangeRate',
    to: '/exchange-rate',
    match: 'exact',
    labelKey: 'nav.exchangeRate',
    Icon: SwapOutlined,
  },
  {
    key: 'contactChannels',
    to: '/contact-channels',
    match: 'exact',
    labelKey: 'nav.contactChannels',
    Icon: PhoneOutlined,
  },
  {
    key: 'users',
    to: '/users',
    match: 'prefix',
    labelKey: 'nav.users',
    Icon: IdcardOutlined,
    children: [
      {
        key: 'usersCustomers',
        to: '/users/customers',
        match: 'prefix',
        labelKey: 'nav.usersCustomers',
      },
      {
        key: 'usersActiveCustomers',
        to: '/users/active-customers',
        match: 'exact',
        labelKey: 'nav.usersActiveCustomers',
      },
      {
        key: 'usersSellers',
        to: '/users/sellers',
        match: 'exact',
        labelKey: 'nav.usersSellers',
      },
      {
        key: 'usersDelivery',
        to: '/users/delivery',
        match: 'exact',
        labelKey: 'nav.usersDelivery',
      },
      {
        key: 'usersAdmins',
        to: '/users/admins',
        match: 'exact',
        labelKey: 'nav.usersAdmins',
      },
    ],
  },
  {
    key: 'notifications',
    to: '/notifications',
    match: 'prefix',
    labelKey: 'nav.notifications',
    Icon: BellOutlined,
  },
  {
    key: 'malls',
    to: '/malls',
    match: 'prefix',
    labelKey: 'nav.malls',
    Icon: BankOutlined,
  },
  {
    key: 'mallCategories',
    to: '/mall-categories',
    match: 'prefix',
    labelKey: 'nav.mallCategories',
    Icon: FolderOutlined,
  },
  {
    key: 'externalShops',
    to: '/external-shops',
    match: 'prefix',
    labelKey: 'nav.externalShops',
    Icon: GlobalOutlined,
  },
  {
    key: 'externalInvoices',
    to: '/external-invoices',
    match: 'exact',
    labelKey: 'nav.externalInvoices',
    Icon: FileDoneOutlined,
  },
  {
    key: 'finance',
    to: '/finance',
    match: 'exact',
    labelKey: 'nav.finance',
    Icon: AccountBookOutlined,
  },
])

/** Admin-only (the API is), so it is slotted in right after "drivers" for admins. */
const LIVE_DRIVERS_ITEM = /** @type {NavItemDef} */ ({
  key: 'liveDrivers',
  to: '/drivers/live',
  match: 'exact',
  labelKey: 'nav.liveDrivers',
  Icon: EnvironmentOutlined,
})

/** Admin-only (the API is): «جداول تسليم الطلبات» for local orders, right after the live map. */
const DELIVERY_RUNS_ITEM = /** @type {NavItemDef} */ ({
  key: 'deliveryRuns',
  to: '/delivery-runs',
  match: 'exact',
  labelKey: 'nav.deliveryRuns',
  Icon: CarryOutOutlined,
})

/** Admin-only (the API is): «تغييرات طلبات المتاجر السورية», right after the orders (owner, 2026-12-03). */
const ORDER_CHANGES_ITEM = /** @type {NavItemDef} */ ({
  key: 'orderChanges',
  to: '/order-changes',
  match: 'exact',
  labelKey: 'nav.orderChanges',
  Icon: DiffOutlined,
})

const SELLERS_ITEM = /** @type {NavItemDef} */ ({
  key: 'sellers',
  to: '/sellers',
  match: 'prefix',
  labelKey: 'nav.sellers',
  Icon: UserAddOutlined,
})

const PROFILE_ITEM = /** @type {NavItemDef} */ ({
  key: 'profile',
  to: '/profile',
  match: 'exact',
  labelKey: 'nav.profile',
  Icon: UserOutlined,
})

/**
 * Mall categories stay in the categories page after cut-over; the mall list
 * remains available as a store-type-filtered view.
 */
const LEGACY_MALL_NAV_KEYS = new Set(['mallCategories'])

/**
 * @param {{ role?: string } | null | undefined} user
 * @param {{ mallCutover?: boolean }} [options] — from GET /api/features
 * @returns {NavItemDef[]}
 */
export function getDashboardNavItems(user, options = {}) {
  if (user && isAdminRole(user.role)) {
    const adminNav = options.mallCutover
      ? ADMIN_ONLY_NAV.filter((item) => !LEGACY_MALL_NAV_KEYS.has(item.key))
      : ADMIN_ONLY_NAV
    const mainNav = MAIN_NAV.flatMap((item) => {
      if (item.key === 'orders') return [item, ORDER_CHANGES_ITEM]
      if (item.key === 'drivers') return [item, LIVE_DRIVERS_ITEM, DELIVERY_RUNS_ITEM]
      return [item]
    })
    return [...mainNav, ...adminNav, SELLERS_ITEM, PROFILE_ITEM]
  }
  return [...MAIN_NAV, PROFILE_ITEM]
}

/**
 * @param {string} pathname
 * @param {string} to
 * @param {'exact' | 'prefix'} match
 */
export function isNavActive(pathname, to, match) {
  if (match === 'prefix') {
    return pathname === to || pathname.startsWith(`${to}/`)
  }
  return pathname === to
}
