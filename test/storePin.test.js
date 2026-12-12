import assert from 'node:assert/strict'
import test from 'node:test'
import {
  isPastPinDate,
  parsePinOrderInput,
  pinStatus,
  todayIso,
} from '../src/views/stores/storePin.js'
import { mapStoreFromApi } from '../src/models/Store.js'

test('a pin position is a whole number from 1 to 999', () => {
  assert.equal(parsePinOrderInput('1'), 1)
  assert.equal(parsePinOrderInput(' 12 '), 12)
  assert.equal(parsePinOrderInput('999'), 999)
  for (const bad of ['', '0', '1000', '-1', '1.5', 'abc', undefined, null]) {
    assert.equal(parsePinOrderInput(bad), null, String(bad))
  }
})

test('today is the browser calendar day, zero-padded', () => {
  assert.equal(todayIso(new Date(2026, 0, 5, 23, 59)), '2026-01-05')
})

test('only a date before today is refused; no date means no end', () => {
  assert.equal(isPastPinDate('2026-12-11', '2026-12-12'), true)
  assert.equal(isPastPinDate('2026-12-12', '2026-12-12'), false)
  assert.equal(isPastPinDate('', '2026-12-12'), false)
})

test('the pin status says what the customer app does with the store', () => {
  assert.deepEqual(pinStatus({ pinOrder: null, pinnedUntil: null, isPinned: false }), {
    key: 'stores.pin.statusNone',
  })
  assert.deepEqual(pinStatus({ pinOrder: 2, pinnedUntil: null, isPinned: true }), {
    key: 'stores.pin.statusPinned',
    params: { order: 2 },
  })
  assert.deepEqual(pinStatus({ pinOrder: 1, pinnedUntil: '2026-12-31', isPinned: true }), {
    key: 'stores.pin.statusPinnedUntil',
    params: { order: 1, date: '2026-12-31' },
  })
  assert.deepEqual(pinStatus({ pinOrder: 1, pinnedUntil: '2026-12-01', isPinned: false }), {
    key: 'stores.pin.statusExpired',
    params: { date: '2026-12-01' },
  })
})

test('the store row carries the pin and the delivered-order counts', () => {
  const row = mapStoreFromApi({
    id: 7, name: 'x', pin_order: 3, pinned_until: '2026-12-31', is_pinned: true,
    recent_delivered_orders: 4, delivered_orders: 19,
  })
  assert.equal(row.pinOrder, 3)
  assert.equal(row.pinnedUntil, '2026-12-31')
  assert.equal(row.isPinned, true)
  assert.equal(row.recentDeliveredOrders, 4)
  assert.equal(row.deliveredOrders, 19)

  const plain = mapStoreFromApi({ id: 8, name: 'y' })
  assert.equal(plain.pinOrder, null)
  assert.equal(plain.isPinned, false)
  assert.equal(plain.recentDeliveredOrders, null)
})
