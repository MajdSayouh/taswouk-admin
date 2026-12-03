import assert from 'node:assert/strict'
import test from 'node:test'
import {
  deltaNumber,
  formatDelta,
  localNoteParts,
  presetRange,
  signedAmount,
} from '../src/utils/orderChangeNotes.js'
import { normalizeOrderDetail } from '../src/utils/orderDetail.js'

const part = (overrides = {}) => ({
  order_id: 11,
  order_type: 'store',
  store_name: 'بقالية الشام',
  store_type: 'syrian',
  status: 'preparing',
  total: 100,
  ...overrides,
})

const detail = (stores, overrides = {}) =>
  normalizeOrderDetail({
    id: 11,
    order_type: 'store',
    store_name: 'بقالية الشام',
    items: [{ product_id: 1, product_name: 'شامبو', product_price: 100, quantity: 1 }],
    stores,
    ...overrides,
  })

test('each local store row of a cart takes notes, a global one does not', () => {
  const parts = localNoteParts(
    detail([
      part(),
      part({ order_id: 12, store_name: 'صيدلية', store_type: 'pharmacy' }),
      part({ order_id: 13, store_name: 'Global', store_type: 'global' }),
      part({ order_id: 14, order_type: 'mall', store_type: '' }),
    ]),
  )
  assert.deepEqual(parts, [
    { orderId: 11, storeName: 'بقالية الشام' },
    { orderId: 12, storeName: 'صيدلية' },
  ])
})

test('an order without parts reads its own section', () => {
  assert.deepEqual(localNoteParts(detail([], { store_type: 'restaurant' })), [
    { orderId: 11, storeName: 'بقالية الشام' },
  ])
  assert.deepEqual(localNoteParts(detail([], { store_type: 'global' })), [])
})

test('an outside-shop order, a mock and nothing take no notes', () => {
  const external = detail([part()], { items: [{ product_id: null, product_name: 'link item' }] })
  assert.equal(external.isExternal, true)
  assert.deepEqual(localNoteParts(external), [])
  assert.deepEqual(localNoteParts({ ...detail([part()]), isMock: true }), [])
  assert.deepEqual(localNoteParts(null), [])
})

test('the amount is signed, two decimals, and none when empty or zero', () => {
  assert.equal(signedAmount('+', 250), '250.00')
  assert.equal(signedAmount('-', 100.5), '-100.50')
  assert.equal(signedAmount('-', -3), '-3.00')
  assert.equal(signedAmount('+', null), null)
  assert.equal(signedAmount('+', ''), null)
  assert.equal(signedAmount('-', 0), null)
})

test('the amount reads with its sign', () => {
  assert.equal(formatDelta('250.00'), '+250 SYP')
  assert.equal(formatDelta('-1500.5'), '−1,500.5 SYP')
  assert.equal(formatDelta(null), '')
  assert.equal(deltaNumber('0.00'), null)
})

test('the presets cover today and the days before it', () => {
  const now = new Date(2026, 11, 3, 15)
  assert.deepEqual(presetRange('today', now), { dateFrom: '2026-12-03', dateTo: '2026-12-03' })
  assert.deepEqual(presetRange('last7', now), { dateFrom: '2026-11-27', dateTo: '2026-12-03' })
  assert.deepEqual(presetRange('last30', now), { dateFrom: '2026-11-04', dateTo: '2026-12-03' })
})
