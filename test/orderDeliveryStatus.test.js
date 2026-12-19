import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import {
  EXTERNAL_PIPELINE,
  EXTERNAL_STAGES,
  canDeliverDirectly,
  fulfillmentStepItemStatus,
  getFulfillmentProgressPercent,
  nextDeliveryStatus,
  orderReachedStatus,
  orderStage,
  stageLabelKey,
} from '../src/utils/orderFulfillment.js'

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

test('a confirmed or preparing order may be marked delivered straight away', () => {
  assert.equal(canDeliverDirectly('confirmed'), true)
  assert.equal(canDeliverDirectly('preparing'), true)
  assert.equal(canDeliverDirectly('CONFIRMED'), true)
})

test('pending, out for delivery and finished orders have no direct delivery', () => {
  // Out for delivery has «تم التسليم» as its ordinary next step instead.
  for (const status of ['pending', 'out_for_delivery', 'delivered', 'cancelled', 'toString', '', null, undefined]) {
    assert.equal(canDeliverDirectly(status), false)
  }
})

test('«تم الشحن» is the stage from when it is marked until the order is delivered or cancelled', () => {
  const shippedAt = '2026-12-19T10:00:00+00:00'
  for (const status of ['confirmed', 'preparing', 'out_for_delivery', 'OUT_FOR_DELIVERY']) {
    assert.equal(orderStage({ status, shippedAt }), 'shipped')
    assert.equal(orderStage({ status, shippedAt: null }), status.toLowerCase())
  }
  for (const status of ['pending', 'delivered', 'cancelled']) {
    assert.equal(orderStage({ status, shippedAt }), status)
  }
  assert.equal(orderStage(null), '')
})

test('an external order\'s steps have «تم الشحن» between delivery and delivered; the rest do not', () => {
  const steps = EXTERNAL_PIPELINE.map((_, i) => fulfillmentStepItemStatus('shipped', i, EXTERNAL_PIPELINE))
  assert.deepEqual(steps, ['finish', 'finish', 'finish', 'finish', 'process', 'wait'])
  assert.equal(getFulfillmentProgressPercent('shipped', EXTERNAL_PIPELINE), 80)
  assert.equal(getFulfillmentProgressPercent('delivered', EXTERNAL_PIPELINE), 100)
  assert.equal(getFulfillmentProgressPercent('out_for_delivery'), 75)
})

test('the external stages read as the owner wrote them: مؤكد، جاري التوصيل، تم الشحن، تم التسليم', () => {
  const pages = JSON.parse(readFileSync(new URL('../src/locales/ar/pages.json', import.meta.url), 'utf8'))
  const label = (key) => key.split('.').reduce((at, k) => at[k], pages)
  assert.deepEqual(
    EXTERNAL_STAGES.map((stage) => label(stageLabelKey(stage, true))),
    ['مؤكد', 'جاري التوصيل', 'تم الشحن', 'تم التسليم'],
  )
  assert.equal(label(stageLabelKey('out_for_delivery')), 'في الطريق')
})
