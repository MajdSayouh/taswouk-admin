import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ORDER_STATUS_KEYS,
  mapTopStore,
  topStoreEditPath,
  topStoresPeriodParams,
} from '../src/utils/topStores.js'

test('every status has a row, with its share of the store orders', () => {
  const store = mapTopStore({
    kind: 'store',
    id: 4,
    name: 'A',
    store_type: 'syrian',
    orders_count: 3,
    statuses: [
      { status: 'delivered', count: 2, amount: 150 },
      { status: 'cancelled', count: 1, amount: 50 },
    ],
  })
  assert.deepEqual(
    store.statuses.map((s) => s.status),
    ORDER_STATUS_KEYS,
  )
  const of = (status) => store.statuses.find((s) => s.status === status)
  assert.deepEqual([of('delivered').count, of('delivered').percent], [2, 66.7])
  assert.deepEqual([of('pending').count, of('pending').percent], [0, 0])
  assert.equal(store.deliveredAmount, 150)
  assert.equal(store.totalAmount, 200)
})

test('what a store does not have stays empty rather than zero', () => {
  const store = mapTopStore({ kind: 'external_shop', id: 1, orders_count: 0 })
  assert.equal(store.contractPercent, null)
  assert.equal(store.productsCount, null)
  assert.equal(store.avgDeliveryMinutes, null)
  assert.equal(store.statuses[0].percent, 0)
})

test('ids repeat across kinds, the row key does not', () => {
  assert.notEqual(
    mapTopStore({ kind: 'store', id: 1 }).key,
    mapTopStore({ kind: 'external_shop', id: 1 }).key,
  )
})

test('a period ends today and counts today', () => {
  const now = new Date(2026, 11, 1, 23, 30)
  assert.deepEqual(topStoresPeriodParams('all', now), {})
  assert.deepEqual(topStoresPeriodParams('today', now), {
    date_from: '2026-12-01',
    date_to: '2026-12-01',
  })
  assert.deepEqual(topStoresPeriodParams('week', now), {
    date_from: '2026-11-25',
    date_to: '2026-12-01',
  })
})

test('each kind opens on the page that manages it', () => {
  const path = (kind, storeType) => topStoreEditPath({ kind, id: 7, storeType })
  assert.equal(path('store', 'syrian'), '/stores/7/edit')
  assert.equal(path('store', 'restaurant'), '/restaurants/7/edit')
  assert.equal(path('store', 'pharmacy'), '/pharmacies/7/edit')
  assert.equal(path('external_shop', 'external_shop'), '/external-shops/7/edit')
  assert.equal(path('moll', 'mall'), '/malls/7/edit')
})
