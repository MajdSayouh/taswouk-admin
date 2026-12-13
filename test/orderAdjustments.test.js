import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  adjustmentAmountProblem,
  adjustmentParts,
  adjustmentSum,
  canVoidAdjustment,
  dueWithAdjustment,
  liveAdjustmentTotal,
  normalizeAdjustment,
  signedAdjustment,
  signedMoney,
} from '../src/utils/orderAdjustments.js'
import { contractBreakdown } from '../src/utils/orderContract.js'
import { normalizeOrderDetail } from '../src/utils/orderDetail.js'

const locale = (lang) =>
  JSON.parse(readFileSync(new URL(`../src/locales/${lang}/pages.json`, import.meta.url), 'utf8'))

let nextLineId = 7000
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

const adjustment = (id, amount, extra = {}) => ({
  id,
  description: `مبلغ ${id}`,
  amount,
  created_at: '2026-12-13T10:00:00+03:00',
  beneficiary: 'merchant',
  beneficiary_label: 'للتاجر',
  created_by: { id: 1, name: 'مدير' },
  voided_at: null,
  voided_by: null,
  void_reason: '',
  ...extra,
})

const part = (orderId, extra = {}) => ({
  order_id: orderId,
  order_type: 'store',
  store_name: `متجر ${orderId}`,
  store_type: 'syrian',
  status: 'confirmed',
  total: 3500,
  adjustment_amount: 2500,
  adjustments: [adjustment(orderId * 10, 2500)],
  adjustments_editable: true,
  ...extra,
})

const cart = (parts, extra = {}) =>
  normalizeOrderDetail({
    id: parts[0]?.order_id ?? 1,
    status: 'confirmed',
    total: parts.reduce((sum, p) => sum + (p.total ?? 0), 0),
    adjustment_amount: parts.reduce((sum, p) => sum + (p.adjustment_amount ?? 0), 0),
    items: parts.map((p) => line(p.order_id)),
    stores: parts,
    ...extra,
  })

test('an adjustment as the API sends it', () => {
  assert.deepEqual(normalizeAdjustment(adjustment(3, -1500, { beneficiary: 'taswouk' })), {
    id: 3,
    description: 'مبلغ 3',
    amount: -1500,
    beneficiary: 'taswouk',
    createdAt: '2026-12-13T10:00:00+03:00',
    createdBy: { id: 1, name: 'مدير' },
    voidedAt: null,
    voidedBy: null,
    voidReason: '',
    live: true,
  })
  const voided = normalizeAdjustment(
    adjustment(4, 50, { voided_at: '2026-12-13T11:00:00+03:00', void_reason: 'خطأ', voided_by: { id: 2, name: 'م' } }),
  )
  assert.equal(voided.live, false)
  assert.equal(voided.voidReason, 'خطأ')
  // A customer's or a merchant's view: no beneficiary, no author.
  const plain = normalizeAdjustment({ id: 5, description: 'x', amount: 10, created_at: null })
  assert.equal(plain.beneficiary, null)
  assert.equal(plain.createdBy, null)
  assert.equal(normalizeAdjustment({ id: 6 }), null)
  assert.equal(normalizeAdjustment(null), null)
})

test('the admin reads each store row’s amounts and whether it can still take one', () => {
  const detail = cart([
    part(11),
    part(12, { adjustment_amount: 0, adjustments: [], adjustments_editable: false, status: 'delivered' }),
    part(13, { adjustment_amount: 0, adjustments: [], status: 'pending' }),
  ])

  const parts = adjustmentParts(detail, { isAdmin: true })

  // Row 12 has none and can take none: nothing to show.
  assert.deepEqual(
    parts.map((p) => [p.orderId, p.storeName, p.adjustmentAmount, p.adjustments.length, p.canEdit]),
    [
      [11, 'متجر 11', 2500, 1, true],
      [13, 'متجر 13', 0, 0, true],
    ],
  )
  assert.equal(adjustmentSum(parts), 2500)
})

test('nobody but the admin, never a mock preview, and a mall part is skipped', () => {
  const detail = cart([part(11), part(12, { order_type: 'mall' })])
  assert.deepEqual(adjustmentParts(detail, { isAdmin: false }), [])
  assert.deepEqual(adjustmentParts({ ...detail, isMock: true }, { isAdmin: true }), [])
  assert.deepEqual(adjustmentParts(null, { isAdmin: true }), [])
  assert.deepEqual(
    adjustmentParts(detail, { isAdmin: true }).map((p) => p.orderId),
    [11],
  )
})

test('a single row read with ?split=true carries its amounts on the order itself', () => {
  const detail = normalizeOrderDetail({
    id: 31,
    status: 'out_for_delivery',
    store_name: 'متجر',
    store_type: 'pharmacy',
    total: 4000,
    adjustment_amount: -500,
    adjustments: [adjustment(1, -500)],
    adjustments_editable: true,
    invoice: { merchant_adjustments: -500 },
    items: [line(31)],
  })

  const [only] = adjustmentParts(detail, { isAdmin: true })
  assert.equal(only.orderId, 31)
  assert.equal(only.adjustmentAmount, -500)
  assert.equal(only.merchantAdjustmentAmount, -500)
  assert.equal(only.canEdit, true)
  assert.equal(detail.merchantAdjustmentAmount, -500)
})

test('the merchant’s due includes the amounts given to them', () => {
  const single = normalizeOrderDetail({
    id: 41,
    status: 'confirmed',
    store_name: 'متجر',
    subtotal: 1100,
    store_subtotal: 1000,
    merchant_fee: 0,
    contract_percent: 10,
    contract_amount: 100,
    fee_mode: 'customer',
    invoice: { merchant_adjustments: 2500 },
    items: [line(41)],
  })
  const breakdown = contractBreakdown(single)
  assert.equal(breakdown.storeDue, 3500)
  assert.equal(breakdown.stores[0].storeTotal, 3500)
  // Taswouk's take is the fee's alone.
  assert.equal(breakdown.amount, 100)

  const twoStores = cart(
    [
      part(51, { contract_percent: 0, store_subtotal: 1000, merchant_fee: 0, invoice: { merchant_adjustments: 2500 } }),
      part(52, { contract_percent: 0, store_subtotal: 600, merchant_fee: 0, invoice: { merchant_adjustments: 0 } }),
    ],
    { subtotal: 1600, store_subtotal: 1600, merchant_fee: 0, contract_amount: 0 },
  )
  const cartBreakdown = contractBreakdown(twoStores)
  assert.deepEqual(
    cartBreakdown.stores.map((s) => s.storeTotal),
    [3500, 600],
  )
  assert.equal(cartBreakdown.storeDue, 4100)
})

test('live sums, signs and the void switch', () => {
  const rows = [
    normalizeAdjustment(adjustment(1, 2500)),
    normalizeAdjustment(adjustment(2, -0.1)),
    normalizeAdjustment(adjustment(3, 900, { voided_at: '2026-12-13T11:00:00+03:00' })),
  ]
  assert.equal(liveAdjustmentTotal(rows), 2499.9)
  assert.equal(signedMoney(2500), '+2500.00')
  assert.equal(signedMoney(-1500), '−1500.00')
  assert.equal(signedAdjustment(1500, 'decrease'), -1500)
  assert.equal(signedAdjustment(1500.5, 'increase'), 1500.5)
  assert.equal(canVoidAdjustment(rows[0], { canEdit: true }), true)
  assert.equal(canVoidAdjustment(rows[0], { canEdit: false }), false)
  assert.equal(canVoidAdjustment(rows[2], { canEdit: true }), false)
})

test('what a typed amount may be, and what the customer will owe', () => {
  assert.equal(adjustmentAmountProblem(null), 'required')
  assert.equal(adjustmentAmountProblem(''), 'required')
  assert.equal(adjustmentAmountProblem(0), 'zero')
  assert.equal(adjustmentAmountProblem(-5), 'zero')
  assert.equal(adjustmentAmountProblem(1.234), 'precision')
  assert.equal(adjustmentAmountProblem(2500), null)
  assert.equal(dueWithAdjustment(1000, 2500), 3500)
  assert.equal(dueWithAdjustment(1000, -400), 600)
  // A wallet or a deposit paid all of it: the difference goes back to the wallet, nothing is due.
  assert.equal(dueWithAdjustment(0, -400), 0)
})

test('every text the row, the panel and the dialog read exists in both languages', () => {
  const keys = [
    'label', 'rowHint', 'title', 'titleStore', 'sumLine', 'action', 'actionTo', 'panelHint', 'empty',
    'colDescription', 'colAmount', 'colBeneficiary', 'colCreatedBy', 'modalTitle', 'modalTitleStore',
    'hint', 'description', 'descriptionPlaceholder', 'descriptionRequired', 'descriptionTooLong',
    'direction', 'increase', 'decrease', 'amount', 'amountRequired', 'precision', 'duePreview',
    'beneficiary', 'beneficiaryRequired', 'submit', 'success', 'error', 'voided', 'void', 'voidAria',
    'voidTitle', 'voidDesc', 'voidOk', 'voidLabel', 'voidPlaceholder', 'voidHint', 'voidReason',
    'voidedBy', 'voidSuccess', 'voidError',
  ]
  for (const lang of ['ar', 'en']) {
    const block = locale(lang).orders.adjustments
    for (const key of keys) assert.ok(block[key], `${lang}: orders.adjustments.${key}`)
    for (const who of ['merchant', 'taswouk']) {
      assert.ok(block.beneficiaryLabel[who], `${lang}: beneficiaryLabel.${who}`)
      assert.ok(block.beneficiaryHint[who], `${lang}: beneficiaryHint.${who}`)
    }
  }
  assert.equal(locale('ar').orders.adjustments.label, 'مبلغ إضافي')
  assert.equal(locale('ar').orders.adjustments.beneficiaryLabel.merchant, 'للتاجر')
})
