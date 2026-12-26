import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeOrderDetail } from '../src/utils/orderDetail.js'
import { formatScheduledFor } from '../src/utils/scheduledOrder.js'

const AT = '2026-12-27T14:30:00+03:00'

test('the scheduled time reaches the order details', () => {
  assert.equal(normalizeOrderDetail({ id: 1, scheduled_for: AT }).scheduledFor, AT)
  assert.equal(normalizeOrderDetail({ id: 1 }).scheduledFor, null)
})

test('it reads in Damascus time, however the server wrote the offset', () => {
  for (const value of [AT, '2026-12-27T11:30:00Z']) {
    assert.match(formatScheduledFor(value, 'en'), /Sunday.*27\/12.*14:30/)
    assert.match(formatScheduledFor(value, 'ar'), /الأحد.*14:30/)
  }
})

test('an order for now shows nothing', () => {
  assert.equal(formatScheduledFor(null, 'ar'), '')
  assert.equal(formatScheduledFor('not a date', 'ar'), '')
})
