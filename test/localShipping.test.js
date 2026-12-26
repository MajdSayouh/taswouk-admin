// «تم الشحن» on a local store's order (owner, 2026-12-26): shipped with an outside company, the
// company required, its cost and waybill then or later, for the record only.
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  COMPANY_MAX,
  cleanCompany,
  companyProblem,
  mapLocalShipment,
  shippedBody,
  shippingDetailsFields,
} from '../src/utils/localShipment.js'
import { getOrderActions } from '../src/views/orders/orderNextAction.js'
import { ordersAwaitingDriver, presentOrderStatuses } from '../src/views/orders/ordersListQuery.js'
import {
  EXTERNAL_PIPELINE,
  FULFILLMENT_PIPELINE,
  LOCAL_SHIPPED_PIPELINE,
  getFulfillmentProgressPercent,
  orderPipeline,
  orderStage,
} from '../src/utils/orderFulfillment.js'

const SHIPPED_AT = '2026-12-26T10:00:00+00:00'
const SHIPMENT = { company: 'الهرم', shippingCost: null, receiptUrl: null }
const local = (status, extra = {}) => ({
  id: '7',
  status,
  shipsByCompany: true,
  shippedEditable: ['confirmed', 'preparing', 'out_for_delivery'].includes(status),
  ...extra,
})
const admin = (o) => getOrderActions(o, { isAdmin: true })

test('the server\'s shipment reads as the dashboard keeps it, and none when there is none', () => {
  assert.deepEqual(
    mapLocalShipment({ company: ' الهرم ', shipping_cost: 15000, receipt_url: 'https://x/w.png' }),
    { company: 'الهرم', shippingCost: 15000, receiptUrl: 'https://x/w.png' },
  )
  assert.deepEqual(mapLocalShipment({ company: 'الهرم', shipping_cost: null, receipt_url: null }), SHIPMENT)
  assert.equal(mapLocalShipment(null), null)
  assert.equal(mapLocalShipment(undefined), null)
  assert.equal(mapLocalShipment({ company: '' }), null)
})

test('the company is required, its spaces folded, and no longer than the server keeps', () => {
  assert.equal(companyProblem(''), 'required')
  assert.equal(companyProblem('   '), 'required')
  assert.equal(companyProblem('الهرم'), null)
  assert.equal(companyProblem('x'.repeat(COMPANY_MAX)), null)
  assert.equal(companyProblem('x'.repeat(COMPANY_MAX + 1)), 'tooLong')
  assert.equal(cleanCompany('  شركة   الهرم  '), 'شركة الهرم')
})

test('marking it shipped sends the company, and the cost only when written', () => {
  assert.deepEqual(shippedBody({ company: ' الهرم ' }), { shipped: true, company: 'الهرم' })
  assert.deepEqual(shippedBody({ company: 'الهرم', shippingCost: null }), { shipped: true, company: 'الهرم' })
  assert.deepEqual(shippedBody({ company: 'الهرم', shippingCost: 15000.5 }), {
    shipped: true, company: 'الهرم', shipping_cost: '15000.50',
  })
  assert.deepEqual(shippedBody({ company: 'الهرم', shippingCost: 0 }), {
    shipped: true, company: 'الهرم', shipping_cost: '0.00',
  })
})

test('its details send only what changed', () => {
  const receipt = new Blob(['x'])
  assert.deepEqual(shippingDetailsFields({ shippingCost: 12000 }), [['shipping_cost', '12000.00']])
  assert.deepEqual(shippingDetailsFields({ receipt }), [['receipt', receipt]])
  assert.deepEqual(shippingDetailsFields({ company: ' القدموس ', shippingCost: null, receipt: null }), [
    ['company', 'القدموس'],
  ])
  assert.deepEqual(shippingDetailsFields({}), [])
})

test('a local order on its way has «تم الشحن» in the menu, beside what it had', () => {
  assert.deepEqual(admin(local('pending')), { primary: 'accept', menu: ['details', 'cancel'] })
  assert.deepEqual(admin(local('confirmed')), {
    primary: 'assignDriver', menu: ['details', 'markShipped', 'deliverDirect', 'cancel'],
  })
  assert.deepEqual(admin(local('preparing')), {
    primary: 'out_for_delivery', menu: ['details', 'markShipped', 'deliverDirect'],
  })
  // Out with a driver: delivered next, as before; not «تم الشحن» as an external order is.
  assert.deepEqual(admin(local('out_for_delivery')), { primary: 'delivered', menu: ['details', 'markShipped'] })
})

test('once shipped, «تم التسليم» is next and it can be taken back', () => {
  const shipped = (status) => local(status, { shippedAt: SHIPPED_AT, localShipment: SHIPMENT })
  assert.deepEqual(admin(shipped('confirmed')), { primary: 'delivered', menu: ['details', 'undoShipped', 'cancel'] })
  assert.deepEqual(admin(shipped('preparing')), { primary: 'delivered', menu: ['details', 'undoShipped'] })
  assert.deepEqual(admin(local('delivered', { shippedAt: SHIPPED_AT, localShipment: SHIPMENT })), {
    primary: 'details', menu: [],
  })
  assert.deepEqual(getOrderActions(shipped('confirmed'), { isAdmin: false }), { primary: 'details', menu: [] })
})

test('a shipped local order is no longer waiting for a driver', () => {
  const orders = [
    local('confirmed'),
    { ...local('confirmed', { shippedAt: SHIPPED_AT, localShipment: SHIPMENT }), id: '8' },
  ]
  assert.deepEqual(ordersAwaitingDriver(orders, () => null).map((o) => o.id), ['7'])
  assert.equal(orderStage(orders[1]), 'shipped')
})

test('the status filter offers «تم الشحن» once a company may ship a local order', () => {
  assert.deepEqual(presentOrderStatuses([local('confirmed')]), ['confirmed', 'shipped'])
  assert.deepEqual(presentOrderStatuses([{ id: '1', status: 'confirmed' }]), ['confirmed'])
})

test('the timeline of a local order shipped with a company: pending, confirmed, shipped, delivered', () => {
  const shipped = local('confirmed', { shippedAt: SHIPPED_AT, localShipment: SHIPMENT })
  assert.deepEqual(orderPipeline(shipped), LOCAL_SHIPPED_PIPELINE)
  assert.deepEqual(LOCAL_SHIPPED_PIPELINE, ['pending', 'confirmed', 'shipped', 'delivered'])
  assert.equal(getFulfillmentProgressPercent(orderStage(shipped), LOCAL_SHIPPED_PIPELINE), 67)
  assert.deepEqual(orderPipeline(local('confirmed')), FULFILLMENT_PIPELINE)
  assert.deepEqual(orderPipeline({ isExternal: true, localShipment: null }), EXTERNAL_PIPELINE)
})
