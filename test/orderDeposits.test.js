import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  DEPOSIT_CARRIER_MAX,
  DEPOSIT_METHODS,
  DEPOSIT_NOTE_MAX,
  DEPOSIT_RECEIPT_MAX_BYTES,
  DEPOSIT_STATUSES,
  buildDepositFormData,
  buildShippingFormData,
  canVoidDeposit,
  canWriteShipping,
  cleanCarrierName,
  depositAmountProblem,
  depositFormFields,
  depositMax,
  depositMaxInDollars,
  depositMethodLabel,
  depositParts,
  depositReviewTag,
  depositState,
  dollarsInLira,
  heldDepositAmount,
  liveDepositTotal,
  methodTakesCarrier,
  normalizeDeposits,
  receiptProblem,
  recordableDepositParts,
  shippingCostProblem,
  shippingFormFields,
} from '../src/utils/orderDeposits.js'
import { normalizeOrderDetail } from '../src/utils/orderDetail.js'

const locale = (lang) =>
  JSON.parse(readFileSync(new URL(`../src/locales/${lang}/pages.json`, import.meta.url), 'utf8'))

// --- who sees «تسجيل عربون» -----------------------------------------------------------------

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

const cart = (stores, items) =>
  normalizeOrderDetail({ id: stores[0]?.order_id ?? 1, order_type: 'store', store_name: 'متجر', status: 'confirmed', items, stores })

const part = (orderId, status, extra = {}) => ({
  order_id: orderId,
  order_type: 'store',
  store_name: `متجر ${orderId}`,
  status,
  total: 25000,
  ...extra,
})

const recordable = (detail, isAdmin = true) => recordableDepositParts(detail, { isAdmin }).map((p) => p.orderId)

test('the deposit is recorded only while a part is confirmed or preparing', () => {
  assert.deepEqual([...DEPOSIT_STATUSES].sort(), ['confirmed', 'preparing'])
  for (const status of ['confirmed', 'preparing']) {
    assert.deepEqual(recordable(cart([part(11, status)], [line(11)])), [11], status)
  }
  for (const status of ['pending', 'out_for_delivery', 'delivered', 'cancelled', '']) {
    assert.deepEqual(recordable(cart([part(11, status)], [line(11)])), [], status)
  }
})

test('admins only', () => {
  const detail = cart([part(11, 'confirmed')], [line(11)])
  assert.deepEqual(recordable(detail, false), [])
  assert.deepEqual(depositParts(detail, { isAdmin: false }), [])
  assert.deepEqual(depositParts(null, { isAdmin: true }), [])
  assert.deepEqual(depositParts({ ...detail, isMock: true }, { isAdmin: true }), [])
})

test('each part of a split cart is its own row, as for «إضافة صنف»', () => {
  const detail = cart(
    [part(20, 'confirmed'), part(21, 'out_for_delivery'), part(22, 'preparing', { total: 900.5 })],
    [line(20), line(21), line(22)],
  )
  assert.deepEqual(recordable(detail), [20, 22])
  // Every part is listed (its deposits stay visible), but only two take a new one.
  assert.deepEqual(
    depositParts(detail, { isAdmin: true }).map(({ orderId, storeName, status, remaining, canRecord }) => ({
      orderId,
      storeName,
      status,
      remaining,
      canRecord,
    })),
    [
      { orderId: 20, storeName: 'متجر 20', status: 'confirmed', remaining: 25000, canRecord: true },
      { orderId: 21, storeName: 'متجر 21', status: 'out_for_delivery', remaining: 25000, canRecord: false },
      { orderId: 22, storeName: 'متجر 22', status: 'preparing', remaining: 900.5, canRecord: true },
    ],
  )
})

test('no deposit on a legacy mall row or an outside-shop order', () => {
  const mall = cart(
    [part(30, 'confirmed', { order_type: 'mall', moll_name: 'مول' }), part(31, 'confirmed')],
    [{ product_name: 'سطر مول', product_price: 5, quantity: 1 }, line(31)],
  )
  assert.deepEqual(recordable(mall), [31])
  assert.deepEqual(depositParts(mall, { isAdmin: true }).map((p) => p.orderId), [31])

  const linked = cart(
    [part(40, 'confirmed')],
    [line(40, { product_id: null, product_external_url: 'https://example.com/item/1' })],
  )
  assert.deepEqual(depositParts(linked, { isAdmin: true }), [])

  const named = cart([part(41, 'preparing', { store_name: 'External' })], [line(41)])
  assert.deepEqual(depositParts(named, { isAdmin: true }), [])

  const mixed = cart(
    [part(42, 'confirmed'), part(43, 'confirmed', { store_name: 'External' })],
    [line(42), line(43, { product_id: null, product_external_url: 'https://example.com/x' })],
  )
  assert.deepEqual(recordable(mixed), [42])
})

test('an order without parts is its own part: its lines’ row, its total and deposit', () => {
  const detail = normalizeOrderDetail({
    id: 50,
    order_type: 'store',
    store_name: 'متجر',
    status: 'preparing',
    total: '18000.00',
    deposit_amount: '2000.00',
    items: [line(50)],
  })
  assert.deepEqual(depositParts(detail, { isAdmin: true }), [
    { orderId: 50, storeName: 'متجر', status: 'preparing', remaining: 18000, depositAmount: 2000, canRecord: true },
  ])
  assert.deepEqual(recordable({ ...detail, status: 'pending' }), [])
})

test('the cart’s deposit_amount is read per part, null when not sent', () => {
  const detail = cart(
    [part(60, 'confirmed', { deposit_amount: '5000.00', total: 20000 }), part(61, 'confirmed')],
    [line(60), line(61)],
  )
  assert.equal(detail.parts[0].depositAmount, 5000)
  assert.equal(detail.parts[1].depositAmount, null)
  const [first, second] = depositParts(detail, { isAdmin: true })
  assert.equal(first.depositAmount, 5000)
  assert.equal(first.remaining, 20000)
  assert.equal(second.depositAmount, null)
})

// --- the amount -------------------------------------------------------------------------------

test('the most a deposit may be is what is still due, in cents and never negative', () => {
  assert.equal(depositMax(25000), 25000)
  assert.equal(depositMax('1234.567'), 1234.57)
  assert.equal(depositMax(0), 0)
  assert.equal(depositMax(-10), 0)
  assert.equal(depositMax(null), 0)
  assert.equal(depositMax('abc'), 0)
})

test('the amount must be above zero, at most the due, to the cent', () => {
  assert.equal(depositAmountProblem(5000, 25000), null)
  assert.equal(depositAmountProblem(25000, 25000), null)
  assert.equal(depositAmountProblem('0.01', 25000), null)
  assert.equal(depositAmountProblem(0.1 + 0.2, 0.3), null)
  assert.equal(depositAmountProblem(null, 25000), 'required')
  assert.equal(depositAmountProblem('', 25000), 'required')
  assert.equal(depositAmountProblem(0, 25000), 'required')
  assert.equal(depositAmountProblem(-1, 25000), 'required')
  assert.equal(depositAmountProblem(25000.01, 25000), 'max')
  assert.equal(depositAmountProblem(1, 0), 'max')
  assert.equal(depositAmountProblem(12.345, 25000), 'precision')
})

// --- the multipart body ---------------------------------------------------------------------

test('the form sends amount with 2 decimals and the method; note and receipt only when given', () => {
  assert.deepEqual(depositFormFields({ amount: 5000, method: 'sham_cash' }), [
    ['amount', '5000.00'],
    ['method', 'sham_cash'],
  ])
  assert.deepEqual(depositFormFields({ amount: '1234.5', method: 'cash_office', note: '   ', receipt: null }), [
    ['amount', '1234.50'],
    ['method', 'cash_office'],
  ])
  const receipt = new File(['%PDF'], 'إيصال.pdf', { type: 'application/pdf' })
  assert.deepEqual(
    depositFormFields({ amount: 0.1 + 0.2, method: 'sham_cash', note: '  حوالة رقم 55  ', receipt }),
    [
      ['amount', '0.30'],
      ['method', 'sham_cash'],
      ['note', 'حوالة رقم 55'],
      ['receipt', receipt],
    ],
  )
  const long = depositFormFields({ amount: 1, method: 'sham_cash', note: 'x'.repeat(DEPOSIT_NOTE_MAX + 50) })
  assert.equal(long[2][1].length, DEPOSIT_NOTE_MAX)
})

test('buildDepositFormData carries the same fields, the receipt under its own name', () => {
  const receipt = new File(['img'], 'receipt.jpg', { type: 'image/jpeg' })
  const fd = buildDepositFormData({ amount: 7500, method: 'cash_office', note: 'ملاحظة', receipt })
  assert.equal(fd.get('amount'), '7500.00')
  assert.equal(fd.get('method'), 'cash_office')
  assert.equal(fd.get('note'), 'ملاحظة')
  const sent = fd.get('receipt')
  assert.ok(sent instanceof Blob)
  assert.equal(sent.name, 'receipt.jpg')
  assert.deepEqual([...fd.keys()], ['amount', 'method', 'note', 'receipt'])

  const bare = buildDepositFormData({ amount: 1, method: 'cash_office', note: '', receipt: null })
  assert.deepEqual([...bare.keys()], ['amount', 'method'])
})

test('who brought it and the shipping cost go only with the methods that take them', () => {
  assert.deepEqual(depositFormFields({ amount: 10, method: 'courier', carrierName: '  أبو   أحمد ' }), [
    ['amount', '10.00'],
    ['method', 'courier'],
    ['carrier_name', 'أبو أحمد'],
  ])
  // The delivery person's name is optional; a cost typed for a company before switching is dropped.
  assert.deepEqual(depositFormFields({ amount: 10, method: 'courier', carrierName: ' ', shippingCost: 25 }), [
    ['amount', '10.00'],
    ['method', 'courier'],
  ])
  assert.deepEqual(
    depositFormFields({ amount: 10, method: 'delivery_company', carrierName: 'القدموس', shippingCost: 25.5, note: 'ن' }),
    [
      ['amount', '10.00'],
      ['method', 'delivery_company'],
      ['carrier_name', 'القدموس'],
      ['shipping_cost', '25.50'],
      ['note', 'ن'],
    ],
  )
  // The waybill has not arrived: no cost is sent, not a zero.
  assert.deepEqual(depositFormFields({ amount: 10, method: 'delivery_company', carrierName: 'القدموس' }), [
    ['amount', '10.00'],
    ['method', 'delivery_company'],
    ['carrier_name', 'القدموس'],
  ])
  assert.deepEqual(depositFormFields({ amount: 10, method: 'sham_cash', carrierName: 'س', shippingCost: 5 }), [
    ['amount', '10.00'],
    ['method', 'sham_cash'],
  ])
  assert.equal(cleanCarrierName('س'.repeat(DEPOSIT_CARRIER_MAX + 5)).length, DEPOSIT_CARRIER_MAX)
  assert.equal(methodTakesCarrier('courier'), true)
  assert.equal(methodTakesCarrier('delivery_company'), true)
  assert.equal(methodTakesCarrier('cash_office'), false)
  assert.equal(methodTakesCarrier(undefined), false)
})

test('the shipping written later sends the cost, the waybill, or both', () => {
  const waybill = new File(['img'], 'waybill.jpg', { type: 'image/jpeg' })
  assert.deepEqual(shippingFormFields({ shippingCost: 25 }), [['shipping_cost', '25.00']])
  assert.deepEqual(shippingFormFields({ shippingCost: 0 }), [['shipping_cost', '0.00']])
  assert.deepEqual(shippingFormFields({ shippingCost: null, receipt: waybill }), [['receipt', waybill]])
  assert.deepEqual(shippingFormFields({}), [])
  const fd = buildShippingFormData({ shippingCost: 12.5, receipt: waybill })
  assert.deepEqual([...fd.keys()], ['shipping_cost', 'receipt'])
  assert.equal(/** @type {File} */ (fd.get('receipt')).name, 'waybill.jpg')

  assert.equal(shippingCostProblem(null), null)
  assert.equal(shippingCostProblem(''), null)
  assert.equal(shippingCostProblem(0), null)
  assert.equal(shippingCostProblem(25.5), null)
  assert.equal(shippingCostProblem(-1), 'invalid')
  assert.equal(shippingCostProblem('abc'), 'invalid')
  assert.equal(shippingCostProblem(1.234), 'precision')
})

test('the shipping is written on a live deposit through a company, in any stage, by an admin', () => {
  const company = { method: 'delivery_company', voidedAt: null }
  assert.equal(canWriteShipping(company, { isAdmin: true }), true)
  assert.equal(canWriteShipping({ ...company, refundedAt: '2026-12-20T10:00:00Z' }, { isAdmin: true }), true)
  assert.equal(canWriteShipping(company, { isAdmin: false }), false)
  assert.equal(canWriteShipping({ ...company, voidedAt: '2026-12-20T10:00:00Z' }, { isAdmin: true }), false)
  assert.equal(canWriteShipping({ method: 'courier' }, { isAdmin: true }), false)
})

test('a receipt is an image or a PDF of at most 8 MB', () => {
  assert.equal(receiptProblem(null), null)
  for (const name of ['a.jpg', 'a.JPEG', 'a.png', 'a.webp', 'a.pdf']) {
    assert.equal(receiptProblem({ name, type: '', size: 1000 }), null, name)
  }
  assert.equal(receiptProblem({ name: 'a.gif', type: 'image/gif', size: 1000 }), 'type')
  assert.equal(receiptProblem({ name: 'a.heic', type: 'image/heic', size: 1000 }), 'type')
  // A name with no extension falls back on the type.
  assert.equal(receiptProblem({ name: 'scan', type: 'application/pdf', size: 1000 }), null)
  assert.equal(receiptProblem({ name: 'scan', type: 'text/plain', size: 1000 }), 'type')
  assert.equal(receiptProblem({ name: 'big.pdf', type: 'application/pdf', size: DEPOSIT_RECEIPT_MAX_BYTES }), null)
  assert.equal(receiptProblem({ name: 'big.pdf', type: 'application/pdf', size: DEPOSIT_RECEIPT_MAX_BYTES + 1 }), 'size')
  assert.equal(DEPOSIT_RECEIPT_MAX_BYTES, 8 * 1024 * 1024)
})

// --- method labels --------------------------------------------------------------------------

test('the methods offered, with the owner’s Arabic labels; the bank only named', () => {
  assert.deepEqual([...DEPOSIT_METHODS], ['cash_office', 'courier', 'delivery_company', 'sham_cash'])
  const ar = locale('ar').orders.deposits.methods
  assert.deepEqual(ar, {
    cash_office: 'نقداً في مكتب تسوق',
    courier: 'بيد شب التوصيل',
    delivery_company: 'شركة توصيل',
    sham_cash: 'شام كاش',
    bank_transfer: 'تحويل بنكي',
  })
  const en = locale('en').orders.deposits.methods
  for (const method of [...DEPOSIT_METHODS, 'bank_transfer']) assert.ok(en[method], method)
})

test('a method label is the panel’s own, then the server’s, then the raw value', () => {
  const ar = locale('ar')
  const t = (key) => key.split('.').reduce((node, part) => node?.[part], ar) ?? key
  assert.equal(depositMethodLabel({ method: 'sham_cash', methodLabel: 'Sham' }, t), 'شام كاش')
  assert.equal(depositMethodLabel({ method: 'cash_office' }, t), 'نقداً في مكتب تسوق')
  // Deposits recorded by it before 2026-12-20.
  assert.equal(depositMethodLabel({ method: 'bank_transfer' }, t), 'تحويل بنكي')
  assert.equal(depositMethodLabel({ method: 'crypto', methodLabel: 'عملة رقمية' }, t), 'عملة رقمية')
  assert.equal(depositMethodLabel({ method: 'crypto', methodLabel: '' }, t), 'crypto')
})

test('every orders.deposits string exists in both languages', () => {
  const keys = (node, prefix = '') =>
    Object.entries(node).flatMap(([key, value]) =>
      value && typeof value === 'object' ? keys(value, `${prefix}${key}.`) : [`${prefix}${key}`],
    )
  const ar = keys(locale('ar').orders.deposits).sort()
  const en = keys(locale('en').orders.deposits).sort()
  assert.deepEqual(en, ar)
  assert.equal(locale('ar').orders.deposits.action, 'تسجيل عربون')
  assert.equal(locale('ar').orders.deposits.refunded, 'أُعيد للمحفظة')
})

// --- live, voided, refunded -----------------------------------------------------------------

const apiDeposit = (extra = {}) => ({
  id: 1,
  amount: '5000.00',
  method: 'sham_cash',
  method_label: 'شام كاش',
  note: '',
  receipt_url: null,
  recorded_by: { id: 3, name: 'دانة' },
  recorded_at: '2026-12-09T10:00:00Z',
  voided_at: null,
  voided_by: null,
  void_reason: '',
  refunded_to_wallet_at: null,
  ...extra,
})

test('the deposits answer is read into numbers and states', () => {
  const data = normalizeDeposits({
    deposit_amount: '7000.00',
    results: [
      apiDeposit({ receipt_url: 'https://cdn.example.com/r/1.jpg', note: ' دفعة أولى ' }),
      apiDeposit({
        id: 2,
        amount: '3000.00',
        method: 'cash_office',
        voided_at: '2026-12-09T11:00:00Z',
        voided_by: { id: 4, name: 'مجد' },
        void_reason: 'سُجّل مرتين',
      }),
      apiDeposit({ id: 3, amount: '2000.00', method: 'bank_transfer', refunded_to_wallet_at: '2026-12-09T12:00:00Z' }),
      apiDeposit({
        id: 4, receipt_url: 'javascript:alert(1)',
        method: 'delivery_company', carrier_name: ' القدموس ', shipping_cost: '25.00',
      }),
      { id: null, amount: '1' },
    ],
  })
  assert.equal(data.depositAmount, 7000)
  assert.equal(data.results.length, 4)
  const [live, voided, refunded, unsafe] = data.results
  assert.deepEqual(live, {
    id: 1,
    amount: 5000,
    // An older server's: the lira, its amount, its recording day.
    currency: 'SYP',
    paidAmount: 5000,
    rate: null,
    paidOn: '2026-12-09',
    method: 'sham_cash',
    methodLabel: 'شام كاش',
    carrierName: '',
    shippingCost: null,
    note: 'دفعة أولى',
    receiptUrl: 'https://cdn.example.com/r/1.jpg',
    recordedBy: { id: 3, name: 'دانة' },
    recordedAt: '2026-12-09T10:00:00Z',
    voidedAt: null,
    voidedBy: null,
    voidReason: '',
    refundedAmount: 0,
    refundedAt: null,
    review: '',
    reviewReason: '',
    state: 'live',
  })
  assert.equal(voided.state, 'voided')
  assert.equal(voided.voidReason, 'سُجّل مرتين')
  assert.deepEqual(voided.voidedBy, { id: 4, name: 'مجد' })
  assert.equal(refunded.state, 'refunded')
  assert.equal(refunded.refundedAt, '2026-12-09T12:00:00Z')
  // Only an http(s) receipt link is kept.
  assert.equal(unsafe.receiptUrl, null)
  assert.equal(unsafe.carrierName, 'القدموس')
  assert.equal(unsafe.shippingCost, 25)

  assert.deepEqual(normalizeDeposits(null), { depositAmount: null, results: [] })
  assert.equal(normalizeDeposits({ results: [] }).depositAmount, null)
})

// --- in the lira or the dollar, with the day it was paid (owner, 2026-12-27) --------------------

test('a dollar deposit is read with what was paid, its rate and its day', () => {
  const [dollar, lira] = normalizeDeposits({
    results: [
      apiDeposit({ amount: '60.00', currency: 'USD', paid_amount: '1.50', rate: '40.00', paid_on: '2026-12-26' }),
      apiDeposit({ id: 2, currency: 'SYP', paid_amount: '5000.00', rate: null, paid_on: '2026-12-25' }),
    ],
  }).results
  assert.deepEqual(
    [dollar.currency, dollar.paidAmount, dollar.rate, dollar.amount, dollar.paidOn],
    ['USD', 1.5, 40, 60, '2026-12-26'],
  )
  assert.deepEqual([lira.currency, lira.paidAmount, lira.rate, lira.paidOn], ['SYP', 5000, null, '2026-12-25'])
})

test('the dollar counts in lira as the server rounds it, and its most is under what is due', () => {
  assert.equal(dollarsInLira(1.5, 40), 60)
  assert.equal(dollarsInLira('2.37', 14950), 35431.5)
  assert.equal(dollarsInLira(1, null), null)
  assert.equal(dollarsInLira(0, 40), null)
  assert.equal(depositMaxInDollars(100, 40), 2.5)
  assert.equal(depositMaxInDollars(100, 30), 3.33)
  assert.ok(dollarsInLira(depositMaxInDollars(100, 7), 7) <= 100)
  assert.equal(depositMaxInDollars(100, null), 0)
  assert.equal(depositMaxInDollars(0, 40), 0)
})

test('the form sends the dollar and the day, the lira as before', () => {
  assert.deepEqual(depositFormFields({ amount: 1.5, method: 'sham_cash', currency: 'USD', paidOn: '2026-12-26' }), [
    ['amount', '1.50'],
    ['method', 'sham_cash'],
    ['currency', 'USD'],
    ['paid_on', '2026-12-26'],
  ])
  assert.deepEqual(depositFormFields({ amount: 10, method: 'sham_cash', currency: 'SYP', paidOn: '26/12/2026' }), [
    ['amount', '10.00'],
    ['method', 'sham_cash'],
  ])
})

test('the deposit window speaks of the currency and the day in both languages', () => {
  for (const lang of ['ar', 'en']) {
    const d = locale(lang).orders.deposits
    for (const key of ['currency', 'currencySyp', 'currencyUsd', 'paidOn', 'paidOnRequired', 'rateLine', 'rateMissing',
      'amountMaxUsd', 'inLira', 'paidOnShown', 'atRate', 'successUsd']) {
      assert.ok(d[key], `${lang}: orders.deposits.${key}`)
    }
  }
})

test('voided wins over refunded; a deposit with neither is live', () => {
  assert.equal(depositState({}), 'live')
  assert.equal(depositState({ refundedAt: '2026-12-09' }), 'refunded')
  assert.equal(depositState({ voidedAt: '2026-12-09' }), 'voided')
  assert.equal(depositState({ voidedAt: '2026-12-09', refundedAt: '2026-12-10' }), 'voided')
})

test('only live deposits count towards the sum', () => {
  const { results } = normalizeDeposits({
    results: [
      apiDeposit({ id: 1, amount: '0.10' }),
      apiDeposit({ id: 2, amount: '0.20' }),
      apiDeposit({ id: 3, amount: '500', voided_at: '2026-12-09' }),
      apiDeposit({ id: 4, amount: '900', refunded_to_wallet_at: '2026-12-09' }),
    ],
  })
  assert.equal(liveDepositTotal(results), 0.3)
  assert.equal(liveDepositTotal(null), 0)
})

test('«إلغاء» shows on a live deposit, for an admin, while the part is confirmed or preparing', () => {
  const live = { voidedAt: null, refundedAt: null }
  for (const status of ['confirmed', 'preparing']) {
    assert.equal(canVoidDeposit(live, { isAdmin: true, status }), true, status)
  }
  for (const status of ['pending', 'out_for_delivery', 'delivered', 'cancelled']) {
    assert.equal(canVoidDeposit(live, { isAdmin: true, status }), false, status)
  }
  assert.equal(canVoidDeposit(live, { isAdmin: false, status: 'confirmed' }), false)
  assert.equal(canVoidDeposit({ voidedAt: '2026-12-09' }, { isAdmin: true, status: 'confirmed' }), false)
  assert.equal(canVoidDeposit({ refundedAt: '2026-12-09' }, { isAdmin: true, status: 'confirmed' }), false)
})

// --- the accountants' word -------------------------------------------------------------------

test('a live deposit says when the accountants have not confirmed it', () => {
  const tag = (row) => depositReviewTag(normalizeDeposits({ results: [{ id: 1, amount: '10', ...row }] }).results[0])
  assert.equal(tag({ review: 'waiting' }), 'waiting')
  assert.equal(tag({ review: 'refused' }), 'refused')
  assert.equal(tag({ review: 'confirmed' }), null)
  assert.equal(tag({ review: '' }), null)
  assert.equal(tag({ review: 'refused', voided_at: '2026-12-20T10:00:00Z' }), null)
  for (const lang of ['ar', 'en']) {
    const labels = locale(lang).orders.deposits
    assert.ok(labels.review.waiting && labels.review.refused && labels.reviewReason && labels.heldLine, lang)
  }
})

test('what waits for the accountants before it goes to the wallet', () => {
  const held = (status, depositAmount, ...rows) =>
    heldDepositAmount(
      normalizeDeposits({ results: rows.map((row, i) => ({ id: i + 1, ...row })) }).results,
      { status, depositAmount },
    )
  const waiting = { amount: '150.00', review: 'waiting' }
  // Nothing removed from the order: it all counts.
  assert.equal(held('confirmed', 150, waiting), 0)
  assert.equal(held('confirmed', 100, waiting), 50)
  assert.equal(held('cancelled', 100, waiting), 150)
  // Money refused never goes back, and money received already did.
  assert.equal(held('cancelled', 150, { amount: '150.00', review: 'refused' }), 0)
  assert.equal(held('confirmed', 100, { amount: '120.00', refunded_amount: '20.00', review: 'confirmed' }), 0)
  assert.equal(
    held('confirmed', 100, { amount: '120.00', refunded_amount: '20.00', review: 'confirmed' }, { amount: '30.00', review: 'waiting' }),
    30,
  )
})
