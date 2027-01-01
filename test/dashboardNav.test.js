import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import {
  filterNavGroups,
  findActiveGroupKey,
  getDashboardNavGroups,
  getDashboardNavItems,
  groupBadgeCount,
  normalizeNavSearch,
  searchNavItems,
} from '../src/navigation/dashboardNav.js'
import {
  NAV_GROUP_STATE_KEY,
  isNavGroupOpen,
  readNavGroupState,
  writeNavGroupState,
} from '../src/navigation/navGroupState.js'
import { isNavPaletteShortcut, navShortcutLabel } from '../src/navigation/navShortcut.js'

const ADMIN = { role: 'admin' }
const SELLER = { role: 'seller' }

// Every page the menu linked to before the groups (2026-12-14), «المستخدمون» sub-items included,
// and the ones added since.
const BEFORE = {
  admin: [
    '/home', '/orders', '/order-changes', '/drivers', '/drivers/live', '/delivery-runs', '/products',
    '/categories', '/stores', '/coupons', '/merchants', '/moderation', '/restaurants', '/pharmacies',
    '/progressive-coupons', '/banners', '/points', '/referrals', '/exchange-rate', '/contact-channels',
    '/users/customers', '/users/active-customers', '/users/behavior', '/users/signup-codes', '/users/sellers', '/users/delivery',
    '/users/admins',
    '/notifications', '/malls', '/mall-categories', '/external-shops', '/external-invoices', '/finance',
    '/sellers', '/profile', '/product-requests',
  ],
  // Not drivers and coupons (2026-12-23): the backend refuses both to sellers.
  seller: ['/home', '/orders', '/products', '/categories', '/stores', '/profile'],
}
BEFORE.adminCutover = BEFORE.admin.filter((to) => to !== '/mall-categories')

const CASES = [
  { name: 'admin', user: ADMIN, options: {}, before: BEFORE.admin },
  { name: 'admin + mallCutover', user: ADMIN, options: { mallCutover: true }, before: BEFORE.adminCutover },
  { name: 'seller', user: SELLER, options: {}, before: BEFORE.seller },
  { name: 'seller + mallCutover', user: SELLER, options: { mallCutover: true }, before: BEFORE.seller },
]

const locales = {
  ar: JSON.parse(readFileSync(new URL('../src/locales/ar/common.json', import.meta.url), 'utf8')),
  en: JSON.parse(readFileSync(new URL('../src/locales/en/common.json', import.meta.url), 'utf8')),
}
const lookup = (lng, key) => key.split('.').reduce((node, part) => node?.[part], locales[lng])
const labelsFor = (key) => [lookup('ar', key), lookup('en', key)]
const paths = (rows) => rows.map((row) => row.item.to)

for (const c of CASES) {
  test(`${c.name}: every page that was in the menu is still there, and nothing else`, () => {
    const after = getDashboardNavItems(c.user, c.options).map((item) => item.to)
    assert.deepEqual([...after].sort(), [...c.before].sort())
  })

  test(`${c.name}: no page twice, and the flat list is the groups in order`, () => {
    const groups = getDashboardNavGroups(c.user, c.options)
    const all = groups.flatMap((g) => g.items)
    assert.equal(new Set(all.map((item) => item.to)).size, all.length)
    assert.equal(new Set(all.map((item) => item.key)).size, all.length)
    assert.deepEqual(getDashboardNavItems(c.user, c.options), all)
    for (const group of groups) assert.ok(group.items.length > 0, `${group.key} is empty`)
  })

  test(`${c.name}: every name has Arabic and English, every page an icon`, () => {
    for (const group of getDashboardNavGroups(c.user, c.options)) {
      for (const key of [group.labelKey, ...group.items.map((item) => item.labelKey)].filter(Boolean)) {
        assert.equal(typeof lookup('ar', key), 'string', `ar ${key}`)
        assert.equal(typeof lookup('en', key), 'string', `en ${key}`)
      }
      for (const item of group.items) assert.ok(item.Icon, `${item.key} has no icon`)
    }
  })
}

test('admin groups follow the agreed order and contents', () => {
  const groups = getDashboardNavGroups(ADMIN)
  assert.deepEqual(
    groups.map((g) => [g.key, g.items.map((item) => item.to)]),
    [
      ['main', ['/home']],
      ['ordersDelivery', ['/orders', '/order-changes', '/external-invoices', '/drivers', '/drivers/live', '/delivery-runs']],
      ['catalog', ['/products', '/moderation', '/product-requests', '/categories', '/mall-categories']],
      ['storesPartners', ['/stores', '/restaurants', '/pharmacies', '/malls', '/external-shops', '/merchants', '/sellers']],
      ['marketing', ['/coupons', '/progressive-coupons', '/banners', '/notifications', '/points', '/referrals']],
      ['users', ['/users/customers', '/users/active-customers', '/users/behavior', '/users/signup-codes', '/users/sellers', '/users/delivery', '/users/admins']],
      ['financeSettings', ['/finance', '/exchange-rate', '/contact-channels', '/profile']],
    ],
  )
  assert.equal(groups[0].labelKey, null)
  for (const group of groups.slice(1)) assert.match(group.labelKey, /^nav\.groups\./)
})

test('mallCutover drops «فئات الماركت» from the catalog only', () => {
  const catalog = getDashboardNavGroups(ADMIN, { mallCutover: true }).find((g) => g.key === 'catalog')
  assert.deepEqual(catalog.items.map((item) => item.key), ['products', 'moderation', 'productRequests', 'categories'])
})

test('sellers keep their short menu: one group, no heading, same order as before', () => {
  for (const options of [{}, { mallCutover: true }]) {
    const groups = getDashboardNavGroups(SELLER, options)
    assert.equal(groups.length, 1)
    assert.equal(groups[0].labelKey, null)
    assert.deepEqual(groups[0].items.map((item) => item.to), BEFORE.seller)
  }
  assert.deepEqual(getDashboardNavGroups(null)[0].items.map((item) => item.to), BEFORE.seller)
})

test('the two «البائعون» pages have different names, in their own groups', () => {
  const groups = getDashboardNavGroups(ADMIN)
  const where = (to) => {
    const group = groups.find((g) => g.items.some((item) => item.to === to))
    return [group.key, group.items.find((item) => item.to === to).labelKey]
  }
  assert.deepEqual(where('/sellers'), ['storesPartners', 'nav.sellers'])
  assert.deepEqual(where('/users/sellers'), ['users', 'nav.usersSellers'])
  assert.equal(lookup('ar', 'nav.sellers'), 'إدارة البائعين')
  assert.equal(lookup('ar', 'nav.usersSellers'), 'حسابات البائعين')
  assert.notEqual(lookup('en', 'nav.sellers'), lookup('en', 'nav.usersSellers'))
})

test('the group of the current page', () => {
  const groups = getDashboardNavGroups(ADMIN)
  assert.equal(findActiveGroupKey(groups, '/home'), 'main')
  assert.equal(findActiveGroupKey(groups, '/drivers/live'), 'ordersDelivery')
  assert.equal(findActiveGroupKey(groups, '/products/12/edit'), 'catalog')
  assert.equal(findActiveGroupKey(groups, '/sellers/create'), 'storesPartners')
  assert.equal(findActiveGroupKey(groups, '/users/customers/7'), 'users')
  assert.equal(findActiveGroupKey(groups, '/exchange-rate'), 'financeSettings')
  assert.equal(findActiveGroupKey(groups, '/nowhere'), null)
  assert.equal(findActiveGroupKey(getDashboardNavGroups(SELLER), '/stores/3/edit'), 'main')
})

test('a folded group shows the sum of its badges', () => {
  const groups = getDashboardNavGroups(ADMIN)
  const byKey = Object.fromEntries(groups.map((g) => [g.key, g]))
  const counts = { orders: 4, moderation: 7, externalInvoices: 2 }
  assert.equal(groupBadgeCount(byKey.ordersDelivery, counts), 6)
  assert.equal(groupBadgeCount(byKey.catalog, counts), 7)
  assert.equal(groupBadgeCount(byKey.marketing, counts), 0)
  assert.equal(groupBadgeCount(byKey.ordersDelivery, { orders: undefined, externalInvoices: NaN }), 0)
})

test('search folds Arabic spellings', () => {
  assert.equal(normalizeNavSearch('  إدارةُ   البائعين '), 'اداره البائعين')
  assert.equal(normalizeNavSearch('آخر الأسعار'), 'اخر الاسعار')
  assert.equal(normalizeNavSearch('مستشفى'), 'مستشفي')
  assert.equal(normalizeNavSearch('Live MAP'), 'live map')
  assert.equal(normalizeNavSearch(null), '')
})

test('search finds pages by their Arabic or English name, best match first', () => {
  const groups = getDashboardNavGroups(ADMIN)
  assert.deepEqual(paths(searchNavItems(groups, 'طلب', labelsFor)).slice(0, 1), ['/orders'])
  assert.ok(paths(searchNavItems(groups, 'طلبات', labelsFor)).includes('/order-changes'))
  assert.deepEqual(paths(searchNavItems(groups, 'سائق', labelsFor)), ['/drivers'])
  assert.deepEqual(paths(searchNavItems(groups, 'coupon', labelsFor)), ['/coupons', '/progressive-coupons'])
  assert.deepEqual(paths(searchNavItems(groups, 'اداره البائعين', labelsFor)), ['/sellers'])
  assert.deepEqual(paths(searchNavItems(groups, 'seller accounts', labelsFor)), ['/users/sellers'])
  assert.deepEqual(paths(searchNavItems(groups, 'الخريطة', labelsFor)), ['/drivers/live'])
  assert.deepEqual(searchNavItems(groups, 'xyz', labelsFor), [])
})

test('an empty search lists every page in menu order', () => {
  const groups = getDashboardNavGroups(ADMIN)
  assert.deepEqual(paths(searchNavItems(groups, '   ', labelsFor)), getDashboardNavItems(ADMIN).map((i) => i.to))
})

test('search only offers pages the user can open', () => {
  const groups = getDashboardNavGroups(SELLER)
  assert.deepEqual(searchNavItems(groups, 'التجار', labelsFor), [])
  assert.deepEqual(paths(searchNavItems(groups, 'products', labelsFor)), ['/products'])
})

test('filtering the menu keeps the matching pages under their groups', () => {
  const groups = filterNavGroups(getDashboardNavGroups(ADMIN), 'بائعين', labelsFor)
  assert.deepEqual(
    groups.map((g) => [g.key, g.items.map((item) => item.to)]),
    [['storesPartners', ['/sellers']], ['users', ['/users/sellers']]],
  )
  assert.deepEqual(filterNavGroups(getDashboardNavGroups(ADMIN), 'xyz', labelsFor), [])
})

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    data,
  }
}

test('folded groups are remembered', () => {
  const storage = memoryStorage()
  assert.deepEqual(readNavGroupState(storage), {})
  writeNavGroupState({ catalog: true, marketing: false }, storage)
  assert.deepEqual(readNavGroupState(storage), { catalog: true, marketing: false })
})

test('unreadable or blocked storage counts as nothing saved', () => {
  assert.deepEqual(readNavGroupState(memoryStorage({ [NAV_GROUP_STATE_KEY]: '{oops' })), {})
  assert.deepEqual(readNavGroupState(memoryStorage({ [NAV_GROUP_STATE_KEY]: '[1,2]' })), {})
  assert.deepEqual(readNavGroupState(memoryStorage({ [NAV_GROUP_STATE_KEY]: '{"a":true,"b":"x"}' })), { a: true })
  const throwing = { getItem() { throw new Error('denied') }, setItem() { throw new Error('quota') } }
  assert.deepEqual(readNavGroupState(throwing), {})
  assert.doesNotThrow(() => writeNavGroupState({ a: true }, throwing))
  assert.deepEqual(readNavGroupState(null), {})
})

test('first visit: the current page\'s group and «الطلبات والتوصيل» are open, the rest folded', () => {
  assert.equal(isNavGroupOpen({}, 'ordersDelivery', 'catalog'), true)
  assert.equal(isNavGroupOpen({}, 'catalog', 'catalog'), true)
  assert.equal(isNavGroupOpen({}, 'marketing', 'catalog'), false)
  assert.equal(isNavGroupOpen({}, 'marketing', null), false)
  // What the user chose wins.
  assert.equal(isNavGroupOpen({ ordersDelivery: false }, 'ordersDelivery', null), false)
  assert.equal(isNavGroupOpen({ marketing: true }, 'marketing', null), true)
})

test('Ctrl+K / ⌘K, also on the Arabic keyboard layout', () => {
  assert.equal(isNavPaletteShortcut({ key: 'k', code: 'KeyK', ctrlKey: true }), true)
  assert.equal(isNavPaletteShortcut({ key: 'K', code: 'KeyK', metaKey: true }), true)
  assert.equal(isNavPaletteShortcut({ key: 'ن', code: 'KeyK', ctrlKey: true }), true)
  assert.equal(isNavPaletteShortcut({ key: 'k', code: 'KeyK' }), false)
  assert.equal(isNavPaletteShortcut({ key: 'k', code: 'KeyK', ctrlKey: true, shiftKey: true }), false)
  assert.equal(isNavPaletteShortcut({ key: 'k', code: 'KeyK', ctrlKey: true, altKey: true }), false)
  assert.equal(isNavPaletteShortcut({ key: 'k', code: 'KeyK', ctrlKey: true, repeat: true }), false)
  assert.equal(isNavPaletteShortcut({ key: 'j', code: 'KeyJ', ctrlKey: true }), false)
  assert.equal(navShortcutLabel('MacIntel'), '⌘K')
  assert.equal(navShortcutLabel('Win32'), 'Ctrl K')
})
