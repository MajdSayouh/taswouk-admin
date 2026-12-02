import assert from 'node:assert/strict'
import test from 'node:test'
import { customerPath, mapCustomerProfile, orderBucket } from '../src/utils/customerProfile.js'
import { ORDER_STATUS_KEYS } from '../src/utils/topStores.js'

test('only a real account id has a page', () => {
  assert.equal(customerPath(7), '/users/customers/7')
  assert.equal(customerPath('7'), '/users/customers/7')
  for (const id of [null, undefined, '', 0, -1, 1.5, 'abc', NaN]) assert.equal(customerPath(id), null)
})

test('delivered is executed, cancelled stands apart, the rest is not executed yet', () => {
  assert.deepEqual(ORDER_STATUS_KEYS.map(orderBucket), [
    'open',
    'open',
    'open',
    'open',
    'delivered',
    'cancelled',
  ])
})

test('every status has a row, with its share of the orders', () => {
  const c = mapCustomerProfile({
    id: 4,
    orders_count: 3,
    statuses: [
      { status: 'delivered', count: 2, amount: 150 },
      { status: 'cancelled', count: 1, amount: 50 },
    ],
  })
  assert.deepEqual(
    c.statuses.map((s) => s.status),
    ORDER_STATUS_KEYS,
  )
  assert.equal(c.statuses.find((s) => s.status === 'delivered').percent, 66.7)
  assert.equal(c.statuses.find((s) => s.status === 'pending').count, 0)
})

test('a store order and a mall order may share an id', () => {
  const { orders } = mapCustomerProfile({
    orders: [
      { id: 5, order_type: 'store', number: 'C-5', status: 'pending', total: 1, stores: ['A'] },
      { id: 5, order_type: 'mall', number: 'C-5', status: 'delivered', total: 2, stores: ['B'] },
    ],
  })
  assert.equal(new Set(orders.map((o) => o.key)).size, 2)
  assert.deepEqual(
    orders.map((o) => o.bucket),
    ['open', 'delivered'],
  )
})

test('an empty answer maps to an empty page', () => {
  const c = mapCustomerProfile({})
  assert.deepEqual([c.ordersCount, c.orders, c.stores, c.addresses], [0, [], [], []])
  assert.ok(c.statuses.every((s) => s.percent === 0))
})
