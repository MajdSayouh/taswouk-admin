import assert from 'node:assert/strict'
import test from 'node:test'
import { buildSellerUpdatePayload } from '../src/models/Seller.js'
import { mapDriverProfile } from '../src/utils/driverProfile.js'
import { mapSellerProfile, sellerPath } from '../src/utils/sellerProfile.js'

test('only a real account id has a page', () => {
  assert.equal(sellerPath('7'), '/sellers/7')
  for (const id of [null, undefined, '', 0, -1, 1.5, 'create', NaN]) assert.equal(sellerPath(id), null)
})

test('an empty answer maps to an empty page', () => {
  const s = mapSellerProfile({})
  assert.deepEqual([s.name, s.ordersCount, s.productsCount, s.salesAmount, s.stores], ['', 0, 0, 0, []])
})

test('the amounts come as text, and a store and an old mall may share an id', () => {
  const s = mapSellerProfile({
    first_name: 'سامر',
    last_name: 'علي',
    sales_amount: '300.50',
    stores: [
      { kind: 'store', id: 4, sales_amount: '300.50', orders_count: 2 },
      { kind: 'moll', id: 4 },
    ],
  })
  assert.equal(s.name, 'سامر علي')
  assert.equal(s.salesAmount, 300.5)
  assert.equal(new Set(s.stores.map((x) => x.key)).size, 2)
})

test('an emptied residence is sent, an absent one is not touched', () => {
  assert.equal(buildSellerUpdatePayload({ residence: ' ' }).residence, '')
  assert.equal(buildSellerUpdatePayload({ residence: ' حمص ' }).residence, 'حمص')
  assert.equal(buildSellerUpdatePayload({}).residence, null)
})

test('the driver carries the fast deliveries, null from an older server', () => {
  assert.equal(mapDriverProfile({}).speed, null)
  const { speed } = mapDriverProfile({
    speed: { timed_count: 8, within_2_minutes: 3, within_3_minutes: 5, under_15_minutes: 6 },
  })
  assert.deepEqual(speed, { timed: 8, within2: 3, within3: 5, under15: 6 })
})
