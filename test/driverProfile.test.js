import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  deliveredThisMonth,
  deliveriesTotal,
  driverPath,
  filterDeliveries,
  mapDriverProfile,
} from '../src/utils/driverProfile.js'
import { findActiveGroupKey, getDashboardNavGroups, isNavActive } from '../src/navigation/dashboardNav.js'

const order = (id, deliveredAt, extra = {}) => ({
  id,
  order_type: 'store',
  number: `C-${id}`,
  total: 10,
  stores: ['متجر الورد'],
  customer_id: 30,
  customer_name: 'ليلى حسن',
  address_text: 'حمص، الإنشاءات',
  created_at: '2026-01-01T08:00:00Z',
  delivered_at: deliveredAt,
  ...extra,
})

test('only a real account id has a page', () => {
  assert.equal(driverPath(7), '/drivers/7')
  assert.equal(driverPath('7'), '/drivers/7')
  for (const id of [null, undefined, '', 0, -1, 1.5, 'live', NaN]) assert.equal(driverPath(id), null)
})

test('an empty answer maps to an empty page', () => {
  const d = mapDriverProfile({})
  assert.deepEqual([d.deliveredCount, d.deliveredAmount, d.orders], [0, 0, []])
  assert.deepEqual([d.lastSeenAt, d.firstDeliveryAt, d.lastDeliveryAt], [null, null, null])
})

test('a store order and a mall order may share an id', () => {
  const { orders } = mapDriverProfile({
    orders: [order(5, null), order(5, null, { order_type: 'mall' })],
  })
  assert.equal(new Set(orders.map((o) => o.key)).size, 2)
})

test('the search reads the number, the customer, the store and the address', () => {
  const { orders } = mapDriverProfile({
    orders: [
      order(1, '2026-12-01T10:00:00Z'),
      order(2, '2026-12-02T10:00:00Z', {
        customer_name: 'سامر', stores: ['صيدلية الشفاء'], address_text: 'دمشق',
      }),
    ],
  })
  for (const [search, ids] of [
    ['c-2', [2]], ['ليلى', [1]], ['الشفاء', [2]], ['حمص', [1]], ['', [1, 2]], ['لا أحد', []],
  ]) {
    assert.deepEqual(filterDeliveries(orders, { search }).map((o) => o.id), ids, search)
  }
})

test('a period includes both its ends and leaves out a delivery without a time', () => {
  const at = (d, h = 0, m = 0) => new Date(2026, 11, d, h, m)
  const { orders } = mapDriverProfile({
    orders: [
      order(1, at(1, 0, 0).toISOString()),
      order(2, at(3, 23, 59).toISOString()),
      order(3, at(4, 0, 1).toISOString()),
      order(4, null),
    ],
  })
  const ids = (filter) => filterDeliveries(orders, filter).map((o) => o.id)
  assert.deepEqual(ids({ from: at(1), to: new Date(2026, 11, 3, 23, 59, 59, 999) }), [1, 2])
  assert.deepEqual(ids({ from: at(2) }), [2, 3])
  assert.deepEqual(ids({}), [1, 2, 3, 4])
})

test('this month starts on its first day, and totals add up what is shown', () => {
  const { orders } = mapDriverProfile({
    orders: [
      order(1, new Date(2026, 11, 1, 0, 0).toISOString(), { total: 100 }),
      order(2, new Date(2026, 10, 30, 23, 59).toISOString(), { total: 50 }),
      order(3, null, { total: 25 }),
    ],
  })
  assert.equal(deliveredThisMonth(orders, new Date(2026, 11, 21)), 1)
  assert.equal(deliveriesTotal(orders), 175)
})

test("a driver's page keeps «السائقون» lit, the live map does not", () => {
  const groups = getDashboardNavGroups({ role: 'ADMIN' })
  const item = groups.flatMap((g) => g.items).find((i) => i.key === 'drivers')
  const lit = (path) => isNavActive(path, item.to, item.match)
  assert.deepEqual(['/drivers', '/drivers/12'].map(lit), [true, true])
  assert.deepEqual(['/drivers/live', '/drivers/', '/drivers/12/x', '/delivery-runs'].map(lit), [
    false, false, false, false,
  ])
  assert.equal(findActiveGroupKey(groups, '/drivers/12'), 'ordersDelivery')
})

test('every string of the page exists in both languages', () => {
  const pages = (lang) =>
    JSON.parse(readFileSync(new URL(`../src/locales/${lang}/pages.json`, import.meta.url), 'utf8'))
  const [ar, en] = [pages('ar').driver, pages('en').driver]
  assert.deepEqual(Object.keys(ar), Object.keys(en))
  const sources = ['views/drivers/DriverDetailPage.jsx', 'components/drivers/DriverLink.jsx']
    .map((file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8'))
    .join('\n')
  for (const [, key] of sources.matchAll(/'driver\.(\w+)'/g)) assert.ok(ar[key], key)
})
