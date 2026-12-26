import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  LOCAL_STORE_TYPES,
  deliveryFeeParts,
  deliveryFeeProblem,
  dueWithFee,
} from '../src/utils/orderDeliveryFee.js'
import { normalizeOrderDetail } from '../src/utils/orderDetail.js'

const locale = (lang) =>
  JSON.parse(readFileSync(new URL(`../src/locales/${lang}/pages.json`, import.meta.url), 'utf8'))

let nextLineId = 9000
const line = (orderId, extra = {}) => ({
  id: (nextLineId += 1),
  order_id: orderId,
  product_id: 5,
  product_name: 'منتج',
  product_price: 1000,
  quantity: 1,
  line_total: 1000,
  ...extra,
})

const part = (orderId, extra = {}) => ({
  order_id: orderId,
  order_type: 'store',
  store_name: `متجر ${orderId}`,
  store_type: 'syrian',
  status: 'confirmed',
  total: 2500,
  delivery_fee: 1500,
  delivery_fee_editable: true,
  ...extra,
})

const cart = (parts, extra = {}) =>
  normalizeOrderDetail({
    id: parts[0]?.order_id ?? 1,
    status: 'confirmed',
    total: parts.reduce((sum, p) => sum + (p.total ?? 0), 0),
    delivery_fee: parts.reduce((sum, p) => sum + (p.delivery_fee ?? 0), 0),
    items: parts.map((p) => line(p.order_id)),
    stores: parts,
    ...extra,
  })

test('the admin reads each store row’s fee and whether it can still be written', () => {
  const detail = cart([part(11), part(12, { delivery_fee: 0, status: 'delivered', delivery_fee_editable: false })])

  assert.deepEqual(deliveryFeeParts(detail, { isAdmin: true }), [
    { orderId: 11, storeName: 'متجر 11', status: 'confirmed', total: 2500, canEdit: true, fee: 1500 },
    { orderId: 12, storeName: 'متجر 12', status: 'delivered', total: 2500, canEdit: false, fee: 0 },
  ])
})

test('nobody but the admin, and never a mock preview', () => {
  const detail = cart([part(11)])
  assert.deepEqual(deliveryFeeParts(detail, { isAdmin: false }), [])
  assert.deepEqual(deliveryFeeParts({ ...detail, isMock: true }, { isAdmin: true }), [])
  assert.deepEqual(deliveryFeeParts(null, { isAdmin: true }), [])
})

test('a merchant’s view carries no fee, so no row', () => {
  const detail = cart([part(11, { delivery_fee: null, delivery_fee_editable: null })])
  assert.deepEqual(deliveryFeeParts(detail, { isAdmin: true }), [])
})

test('a global store with no fee and no way to write one shows nothing; a mall part is skipped', () => {
  const detail = cart([
    part(11, { store_type: 'global', delivery_fee: 0, delivery_fee_editable: false }),
    part(12, { order_type: 'mall' }),
  ])
  assert.deepEqual(deliveryFeeParts(detail, { isAdmin: true }), [])
  assert.ok(LOCAL_STORE_TYPES.has('restaurant'))
  assert.ok(!LOCAL_STORE_TYPES.has('global'))
})

test('a single row read with ?split=true carries its fee on the order itself', () => {
  const detail = normalizeOrderDetail({
    id: 31,
    status: 'preparing',
    store_name: 'متجر',
    store_type: 'pharmacy',
    total: 4000,
    delivery_fee: 2000,
    delivery_fee_editable: true,
    items: [line(31)],
  })

  assert.deepEqual(deliveryFeeParts(detail, { isAdmin: true }), [
    { orderId: 31, storeName: 'متجر', status: 'preparing', total: 4000, canEdit: true, fee: 2000 },
  ])
})

test('what a typed fee may be', () => {
  assert.equal(deliveryFeeProblem(null), 'required')
  assert.equal(deliveryFeeProblem(''), 'required')
  assert.equal(deliveryFeeProblem('x'), 'required')
  assert.equal(deliveryFeeProblem(-1), 'negative')
  assert.equal(deliveryFeeProblem(1.234), 'precision')
  assert.equal(deliveryFeeProblem(0), null)
  assert.equal(deliveryFeeProblem(1500.5), null)
})

test('what the customer owes with another fee, never below zero', () => {
  assert.equal(dueWithFee(2500, 1500, 2000), 3000)
  assert.equal(dueWithFee(2500, 1500, 0), 1000)
  // A deposit paid all of it: lowering the fee sends the excess to the wallet, nothing is due.
  assert.equal(dueWithFee(0, 50, 0), 0)
})

test('every text the row and the dialog read exists in both languages', () => {
  const keys = [
    'label', 'edit', 'editTo', 'rowHint', 'modalTitle', 'modalTitleStore', 'hint', 'amount',
    'duePreview', 'zeroHint', 'required', 'negative', 'precision', 'submit', 'success', 'error',
  ]
  for (const lang of ['ar', 'en']) {
    const block = locale(lang).orders.deliveryFee
    for (const key of keys) assert.ok(block[key], `${lang}: orders.deliveryFee.${key}`)
  }
  assert.equal(locale('ar').orders.deliveryFee.label, 'قيمة التوصيل')
})

test('the order carries the free delivery zone the backend read, and nothing it did not', () => {
  assert.equal(cart([part(11)], { delivery_zone: 'inside' }).deliveryZone, 'inside')
  assert.equal(cart([part(11)], { delivery_zone: 'outside' }).deliveryZone, 'outside')
  assert.equal(cart([part(11)], { delivery_zone: null }).deliveryZone, null)
  // A backend from before the zone sends no such field.
  assert.equal(cart([part(11)]).deliveryZone, null)
})

test('a local order in the free zone still reads 0, with no edit', () => {
  const detail = cart([part(11, { delivery_fee: 0, delivery_fee_editable: false })], { delivery_zone: 'inside' })
  const [row] = deliveryFeeParts(detail, { isAdmin: true })
  assert.equal(row.fee, 0)
  assert.equal(row.canEdit, false)
})

test('the zone reads in both languages', () => {
  for (const lang of ['ar', 'en']) {
    for (const key of ['inside', 'outside', 'insideHint', 'outsideHint']) {
      assert.ok(locale(lang).orders.deliveryZone[key], `${lang}: orders.deliveryZone.${key}`)
    }
  }
})
