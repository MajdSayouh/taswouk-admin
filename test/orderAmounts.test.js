import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { merchantStatement } from '../src/utils/merchantStatement.js'
import { moneyText, oldLiraText } from '../src/utils/moneyText.js'
import { normalizeOrderDetail } from '../src/utils/orderDetail.js'
import { orderListAmounts, orderListMoney } from '../src/utils/orderListAmounts.js'
import { filterOrders, parseOrdersListParams } from '../src/views/orders/ordersListQuery.js'

const invoice = (extra = {}) => ({
  store_gross: 6520, merchant_fee: 326, merchant_fee_percent: 5, merchant_adjustments: 0, store_total: 6194, ...extra,
})

/** One order as the API sends it to its merchant: their prices, no wallet, no fee fields. */
const sellerOrder = (parts, header = {}) => ({
  id: 2348, number: 'C-2348', order_type: 'store', store_name: 'متجر', status: 'confirmed',
  subtotal: 6520, total: 6194, wallet_amount_applied: 0, items: [],
  ...header,
  stores: parts.map((part, i) => ({ order_id: 2348 + i, order_type: 'store', store_name: `متجر ${i + 1}`, status: 'confirmed', total: 6194, ...part })),
})

// --- the merchant's statement ---------------------------------------------------------------

test('order C-2348 for its merchant: 6520 − 326 = 6194', () => {
  const statement = merchantStatement(normalizeOrderDetail(sellerOrder([{ invoice: invoice() }])))
  assert.deepEqual(statement, {
    cancelled: 'none', products: 6520, fee: -326, adjustment: 0, due: 6194,
    fees: [{ key: '2348', name: 'متجر 1', percent: 5, amount: 326 }],
  })
})

test('several store rows of one merchant add up, extra amounts included', () => {
  const statement = merchantStatement(
    normalizeOrderDetail(
      sellerOrder([
        { invoice: invoice({ merchant_adjustments: 100.5, store_total: 6294.5 }) },
        { invoice: invoice({ store_gross: 1000, merchant_fee: 0, merchant_fee_percent: null, store_total: 1000 }) },
      ]),
    ),
  )
  assert.equal(statement.products + statement.fee + statement.adjustment, statement.due)
  assert.equal(statement.due, 7294.5)
  assert.equal(statement.fees.length, 1)
})

test('a fee the customer pays leaves no trace for the merchant', () => {
  const statement = merchantStatement(
    normalizeOrderDetail(sellerOrder([{ invoice: invoice({ merchant_fee: 0, merchant_fee_percent: null, store_total: 6520 }) }])),
  )
  assert.equal(statement.fee, 0)
  assert.deepEqual(statement.fees, [])
})

test('without an e-invoice on every row nothing is claimed as owed', () => {
  assert.equal(merchantStatement(normalizeOrderDetail(sellerOrder([{ invoice: invoice() }, { invoice: null }]))), null)
  assert.equal(merchantStatement(normalizeOrderDetail(sellerOrder([]))), null)
  assert.equal(merchantStatement(null), null)
  // A single row (`?split=true`) carries its invoice on the order itself.
  assert.equal(merchantStatement(normalizeOrderDetail(sellerOrder([], { invoice: invoice() }))).due, 6194)
})

test('a cancelled order says so', () => {
  const detail = normalizeOrderDetail(sellerOrder([{ invoice: invoice(), status: 'cancelled' }]))
  assert.equal(merchantStatement(detail).cancelled, 'all')
})

/** A list row as the fetcher builds it, as far as its money goes. */
const listRow = (raw) => ({ id: String(raw.id), status: raw.status, total: raw.total, parts: raw.stores ?? [], ...orderListMoney(raw) })

// --- the orders list ------------------------------------------------------------------------

test('the list shows the order value, and the cash due when the wallet or a deposit paid a part', () => {
  const row = (extra) => orderListAmounts(listRow({ id: 1, status: 'confirmed', total: 6270, ...extra }))
  assert.deepEqual(row({ wallet_amount_applied: 250 }), { value: 6520, cash: 6270 })
  assert.deepEqual(row({ wallet_amount_applied: 0.1, deposit_amount: 0.2, total: 0 }), { value: 0.3, cash: 0 })
  assert.deepEqual(row({}), { value: 6270, cash: null })
  // No cash is due on a cancelled order; a cart with a cancelled store still holds its amounts.
  assert.deepEqual(row({ wallet_amount_applied: 250, status: 'cancelled' }), { value: 6520, cash: null })
  assert.deepEqual(
    row({ wallet_amount_applied: 250, stores: [{ order_id: 1, status: 'confirmed' }, { order_id: 2, status: 'cancelled' }] }),
    { value: 6520, cash: null },
  )
})

test('a merchant row knows whether its total is what they are owed', () => {
  assert.equal(listRow(sellerOrder([{ invoice: invoice() }])).hasInvoice, true)
  assert.equal(listRow(sellerOrder([{ invoice: null }])).hasInvoice, false)
  assert.equal(listRow(sellerOrder([])).hasInvoice, false)
})

test('the amount search finds an order by its value or by its cash', () => {
  const rows = [
    listRow({ id: 1, status: 'confirmed', total: 6270, wallet_amount_applied: 250 }),
    listRow({ id: 2, status: 'confirmed', total: 900 }),
  ]
  const none = parseOrdersListParams(new URLSearchParams())
  const ids = (extra) => filterOrders(rows, { ...none, ...extra }).map((o) => o.id)
  assert.deepEqual(ids({ total: '6520' }), ['1'])
  assert.deepEqual(ids({ total: '6270' }), ['1'])
  assert.deepEqual(ids({ q: '6520' }), ['1'])
  assert.deepEqual(ids({ total: '900' }), ['2'])
})

// --- new and old pounds ---------------------------------------------------------------------

test('100 old pounds are one new pound', () => {
  assert.equal(oldLiraText(6194), '619,400')
  assert.equal(oldLiraText(5956.5), '595,650')
  assert.equal(oldLiraText(-400), '−40,000')
  assert.equal(moneyText(-250, true), '−250.00 SYP')
  assert.equal(moneyText(200, true), '+200.00 SYP')
  assert.equal(moneyText(0, true), '0.00 SYP')
})

test('both languages name every line', () => {
  for (const lang of ['ar', 'en']) {
    const { orders } = JSON.parse(readFileSync(new URL(`../src/locales/${lang}/pages.json`, import.meta.url), 'utf8'))
    for (const key of ['colValue', 'colDueToYou', 'cashPart', 'filterAmount', 'filterTotal']) assert.ok(orders[key], `${lang}: ${key}`)
    for (const key of ['currencyNote', 'oldLira']) assert.ok(orders.statement[key], `${lang}: statement.${key}`)
    for (const key of ['title', 'products', 'fee', 'feeWithPercent', 'feeHint', 'adjustment', 'adjustmentHint', 'due', 'dueHint', 'cancelledAll']) {
      assert.ok(orders.merchantStatement[key], `${lang}: merchantStatement.${key}`)
    }
  }
})
