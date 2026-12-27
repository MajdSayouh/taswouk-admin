import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { mapStoreOrdersPage, storeOrderPath, storeOrdersLogPath } from '../src/utils/storeOrders.js'
import { parseOrdersListParams } from '../src/views/orders/ordersListQuery.js'

test('the count is of every page, each order with its date', () => {
  const page = mapStoreOrdersPage({
    count: 31,
    page: 1,
    page_size: 10,
    results: [
      {
        id: 7,
        number: 'C-6',
        customer: { id: 2, name: 'سلمى' },
        status: 'delivered',
        created_at: '2026-12-20T10:00:00+03:00',
        delivered_at: '2026-12-21T12:00:00+03:00',
        sale: '150.50',
      },
    ],
  })
  assert.equal(page.count, 31)
  assert.deepEqual(page.items, [
    {
      id: 7,
      number: 'C-6',
      customerName: 'سلمى',
      status: 'delivered',
      createdAt: '2026-12-20T10:00:00+03:00',
      deliveredAt: '2026-12-21T12:00:00+03:00',
      amount: 150.5,
    },
  ])
})

test('no answer yet reads as no orders', () => {
  assert.deepEqual(mapStoreOrdersPage(undefined), { count: 0, items: [] })
})

test('an order opens the orders page narrowed to its number', () => {
  const path = storeOrderPath({ number: 'C-6' })
  assert.equal(path, '/orders?order=C-6')
  assert.equal(parseOrdersListParams(new URLSearchParams(path.split('?')[1])).order, 'C-6')
})

test('«سجل الطلبات» opens the store\'s own log page (owner, 2026-12-27)', () => {
  assert.equal(storeOrdersLogPath(284), '/stores/284/orders')
  assert.equal(storeOrdersLogPath('12'), '/stores/12/orders')
})

test('the log page and its link have their words in Arabic and English', () => {
  const locale = (lang) =>
    JSON.parse(readFileSync(new URL(`../src/locales/${lang}/pages.json`, import.meta.url), 'utf8'))
  assert.equal(locale('ar').stores.orders.log, 'سجل الطلبات')
  for (const lang of ['ar', 'en']) {
    const orders = locale(lang).stores.orders
    for (const key of ['log', 'logTitle', 'storeProducts', 'editStore', 'jump']) {
      assert.ok(orders[key], `${lang} stores.orders.${key}`)
    }
  }
})
