import assert from 'node:assert/strict'
import test from 'node:test'
import { nextDeliveryStatus, orderReachedStatus } from '../src/utils/orderFulfillment.js'

test('an order being prepared goes out, and one that is out gets delivered', () => {
  assert.equal(nextDeliveryStatus('preparing'), 'out_for_delivery')
  assert.equal(nextDeliveryStatus('out_for_delivery'), 'delivered')
  assert.equal(nextDeliveryStatus('OUT_FOR_DELIVERY'), 'delivered')
})

test('every other status has no delivery step', () => {
  for (const status of ['pending', 'confirmed', 'delivered', 'cancelled', 'toString', '', null, undefined]) {
    assert.equal(nextDeliveryStatus(status), null)
  }
})

test('a cart that only partly moved has not reached the status', () => {
  assert.equal(orderReachedStatus({ status: 'delivered' }, 'delivered'), true)
  assert.equal(orderReachedStatus({ status: 'out_for_delivery' }, 'delivered'), false)
  assert.equal(orderReachedStatus(null, 'delivered'), false)
})
