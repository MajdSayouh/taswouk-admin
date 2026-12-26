import assert from 'node:assert/strict'
import test from 'node:test'
import { mapStoreOrdersPage, storeOrderPath } from '../src/utils/storeOrders.js'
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
