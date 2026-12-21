import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { contractBreakdown } from '../src/utils/orderContract.js'
import { normalizeOrderDetail } from '../src/utils/orderDetail.js'
import { cancelledScope, orderStatement } from '../src/utils/orderStatement.js'

const locale = (lang) =>
  JSON.parse(readFileSync(new URL(`../src/locales/${lang}/pages.json`, import.meta.url), 'utf8'))

/** One admin order of one store, as the API sends it; the part follows the header. */
const raw = (header = {}, part = {}) => ({
  id: 2348,
  order_type: 'store',
  store_name: 'متجر',
  status: 'confirmed',
  subtotal: 6520,
  total: 6520,
  store_subtotal: 6520,
  contract_amount: 0,
  merchant_fee: 0,
  deposit_amount: 0,
  delivery_fee: 0,
  adjustment_amount: 0,
  items: [],
  ...header,
  stores: [
    {
      order_id: 2348,
      order_type: 'store',
      store_name: 'متجر',
      status: header.status ?? 'confirmed',
      total: header.total ?? 6520,
      contract_percent: 5,
      fee_mode: 'merchant',
      store_subtotal: header.store_subtotal ?? 6520,
      merchant_fee: header.merchant_fee ?? 0,
      ...part,
    },
  ],
})

const statementOf = (payload) => {
  const detail = normalizeOrderDetail(payload)
  return orderStatement(detail, contractBreakdown(detail))
}

const sum = (values) => Math.round(values.reduce((total, value) => total + value * 100, 0)) / 100

/** Each block's lines must add up to its own last line: what the screen promises. */
function assertAddsUp({ customer: c, merchant: m, taswouk: k }) {
  assert.equal(sum([c.products, c.discount, c.progressiveDiscount, c.adjustment, c.deliveryFee]), c.orderValue)
  assert.equal(sum([c.orderValue, c.wallet, c.deposit, c.difference]), c.due)
  if (m) assert.equal(sum([m.products, m.fee, m.adjustment]), m.due)
  if (k) {
    assert.equal(sum([k.collected, k.paid]), k.left)
    assert.equal(sum(k.terms.map((term) => term.amount)), k.left)
  }
}

test('order C-2348: the wallet and a merchant-paid fee', () => {
  const statement = statementOf(
    raw({ total: 6270, wallet_amount_applied: 250, merchant_fee: 326, contract_amount: 326 }),
  )
  assertAddsUp(statement)
  assert.equal(statement.customer.orderValue, 6520)
  assert.equal(statement.customer.wallet, -250)
  assert.equal(statement.customer.due, 6270)
  assert.equal(statement.customer.difference, 0)
  assert.deepEqual(statement.merchant, { products: 6520, fee: -326, adjustment: 0, due: 6194 })
  assert.deepEqual(statement.taswouk, {
    collected: 6270,
    paid: -6194,
    left: 76,
    terms: [
      { key: 'fee', amount: 326 },
      { key: 'wallet', amount: -250 },
    ],
  })
})

test('every kind of amount at once still adds up', () => {
  // 7000 − 700 − 100 + 150 + 200 = 6550; − 250 wallet − 500 deposit = 5800.
  const statement = statementOf(
    raw(
      {
        subtotal: 7000, store_subtotal: 6500, contract_amount: 500, discount_amount: 700, coupon_code: 'X',
        progressive_discount_applied: 100, adjustment_amount: 150, delivery_fee: 200,
        wallet_amount_applied: 250, deposit_amount: 500, total: 5800,
      },
      { fee_mode: 'customer', invoice: { merchant_adjustments: 100 } },
    ),
  )
  assertAddsUp(statement)
  assert.equal(statement.customer.orderValue, 6550)
  assert.equal(statement.customer.deposit, -500)
  assert.equal(statement.merchant.due, 6600)
  assert.equal(statement.taswouk.left, -800)
  assert.deepEqual(statement.taswouk.terms.map((term) => term.key), [
    'fee', 'deliveryFee', 'adjustment', 'discount', 'wallet', 'deposit',
  ])
})

test('fractions are summed in whole cents', () => {
  const statement = statementOf(
    raw({
      subtotal: 100.1, store_subtotal: 100.1, wallet_amount_applied: 0.2, total: 99.9,
      merchant_fee: 5.01, contract_amount: 5.01,
    }),
  )
  assertAddsUp(statement)
  assert.equal(statement.customer.difference, 0)
  assert.equal(statement.taswouk.left, 4.81)
})

test('what the lines do not explain is a line of its own, never a silent gap', () => {
  // A legacy mall row reports no wallet, though its total is net of it.
  const statement = statementOf(raw({ total: 6400 }))
  assertAddsUp(statement)
  assert.equal(statement.customer.difference, -120)
})

test('a cancelled row keeps its amounts, so no cash is claimed for Taswouk', () => {
  const whole = statementOf(raw({ status: 'cancelled' }))
  assert.equal(whole.cancelled, 'all')
  assert.equal(whole.taswouk, null)
  assert.notEqual(whole.merchant, null)

  const cart = raw()
  cart.stores.push({ ...cart.stores[0], order_id: 2349, status: 'cancelled' })
  assert.equal(statementOf(cart).cancelled, 'some')
  assert.equal(statementOf(cart).taswouk, null)

  assert.equal(cancelledScope(null), 'none')
  assert.equal(cancelledScope({ parts: [], status: 'cancelled' }), 'all')
})

test('without the fee figures only the customer block is left', () => {
  const { store_subtotal: _s, contract_amount: _a, merchant_fee: _f, stores: _p, ...plain } = raw()
  const statement = statementOf(plain)
  assert.equal(statement.merchant, null)
  assert.equal(statement.taswouk, null)
  assert.equal(statement.customer.due, 6520)
  assert.equal(orderStatement(null, null), null)
})

test('both languages name every line, term and hint', () => {
  for (const lang of ['ar', 'en']) {
    const texts = locale(lang).orders.statement
    for (const key of [
      'customerTitle', 'merchantTitle', 'taswoukTitle', 'products', 'orderValue', 'orderValueHint',
      'wallet', 'walletHint', 'deposit', 'depositHint', 'difference', 'differenceHint', 'customerDue',
      'customerDueHint', 'merchantProducts', 'merchantProductsHint', 'fee', 'feeHintMerchant',
      'feeHintCustomer', 'merchantAdjustment', 'merchantAdjustmentHint', 'merchantDue', 'merchantDueHint',
      'collected', 'paid', 'left', 'leftHint', 'cancelledAll', 'cancelledSome', 'helpAria',
    ]) {
      assert.ok(texts[key], `${lang}: ${key}`)
    }
    for (const key of ['fee', 'deliveryFee', 'adjustment', 'discount', 'wallet', 'deposit', 'difference']) {
      assert.ok(texts.terms[key], `${lang}: terms.${key}`)
    }
  }
})
