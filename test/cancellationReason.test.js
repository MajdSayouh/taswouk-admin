import assert from 'node:assert/strict'
import test from 'node:test'
import { cancellationReasons } from '../src/utils/cancellationReason.js'
import { normalizeOrderDetail } from '../src/utils/orderDetail.js'

const part = (order_id, store_name, cancellation_reason, status = 'cancelled') => ({
  order_id,
  store_name,
  status,
  cancellation_reason,
})

const reasonsOf = (raw) => cancellationReasons(normalizeOrderDetail(raw))

test('an order the customer cancelled shows their reason', () => {
  assert.deepEqual(reasonsOf({ id: 1, stores: [part(1, 'أ', ' تأخر الطلب ')] }), [
    { reason: 'تأخر الطلب', sellers: [] },
  ])
})

test('one reason for the whole cart is listed once', () => {
  assert.deepEqual(
    reasonsOf({ id: 1, stores: [part(1, 'أ', 'تأخر'), part(2, 'ب', 'تأخر')] }),
    [{ reason: 'تأخر', sellers: [] }],
  )
})

test('a cart cancelled in part names the sellers', () => {
  assert.deepEqual(
    reasonsOf({
      id: 1,
      stores: [part(1, 'أ', 'غالي'), part(2, 'ب', 'خطأ'), part(3, 'ج', null, 'pending')],
    }),
    [
      { reason: 'غالي', sellers: ['أ'] },
      { reason: 'خطأ', sellers: ['ب'] },
    ],
  )
})

test('a single row carries the reason on the order itself', () => {
  assert.deepEqual(reasonsOf({ id: 1, cancellation_reason: 'تأخر' }), [
    { reason: 'تأخر', sellers: [] },
  ])
})

test('no reason, nothing shown', () => {
  assert.deepEqual(reasonsOf({ id: 1, stores: [part(1, 'أ', null), part(2, 'ب', '  ')] }), [])
  assert.deepEqual(reasonsOf({ id: 1 }), [])
})

test('an order that has not loaded has no reasons', () => {
  assert.deepEqual(cancellationReasons(null), [])
})
