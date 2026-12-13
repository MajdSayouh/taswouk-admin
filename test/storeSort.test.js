import assert from 'node:assert/strict'
import test from 'node:test'
import { DEFAULT_STORE_SORT, parseStoreSort, sortStores } from '../src/views/stores/storeSort.js'

const row = (id, fields = {}) => ({
  id: String(id),
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  isPinned: false,
  pinOrder: null,
  recentDeliveredOrders: 0,
  deliveredOrders: 0,
  ...fields,
})
const ids = (rows) => rows.map((r) => r.id)

test('an unknown or missing sort falls back to the app order', () => {
  assert.equal(DEFAULT_STORE_SORT, 'popular')
  for (const value of [null, undefined, '', 'oldest']) assert.equal(parseStoreSort(value), 'popular')
  for (const value of ['newest', 'popular', 'updated']) assert.equal(parseStoreSort(value), value)
})

test('newest first is by the date the store was added', () => {
  const rows = [
    row(1, { createdAt: '2026-03-01T00:00:00Z' }),
    row(2, { createdAt: '2026-05-01T00:00:00Z' }),
    row(3, { createdAt: '2026-04-01T00:00:00Z' }),
  ]
  assert.deepEqual(ids(sortStores(rows, 'newest')), ['2', '3', '1'])
})

test('recently updated is by the last change, a store with none last', () => {
  const rows = [
    row(1, { updatedAt: '2026-12-01T10:00:00Z' }),
    row(2, { updatedAt: null }),
    row(3, { updatedAt: '2026-12-13T08:00:00Z' }),
  ]
  assert.deepEqual(ids(sortStores(rows, 'updated')), ['3', '1', '2'])
})

test('most ordered: a pin in force, then 30 days, then all, then newest', () => {
  const rows = [
    row(1, { recentDeliveredOrders: 5, deliveredOrders: 5 }),
    row(2, { isPinned: true, pinOrder: 2 }),
    row(3, { recentDeliveredOrders: 5, deliveredOrders: 9 }),
    row(4, { isPinned: false, pinOrder: 1, recentDeliveredOrders: 1 }), // expired pin
    row(5, { isPinned: true, pinOrder: 1 }),
    row(6, { createdAt: '2026-06-01T00:00:00Z' }),
    row(7),
  ]
  assert.deepEqual(ids(sortStores(rows, 'popular')), ['5', '2', '3', '1', '4', '6', '7'])
})

test('sorting leaves the given list as it was', () => {
  const rows = [row(1, { createdAt: '2026-01-01T00:00:00Z' }), row(2, { createdAt: '2026-02-01T00:00:00Z' })]
  sortStores(rows, 'newest')
  assert.deepEqual(ids(rows), ['1', '2'])
})
