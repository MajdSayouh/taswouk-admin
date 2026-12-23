import assert from 'node:assert/strict'
import test from 'node:test'
import {
  creditFailure,
  customerWalletPath,
  isWalletRouteMissing,
  mapCustomerWallet,
  newCreditRequestId,
  referralSummary,
  sourceState,
} from '../src/utils/customerWallet.js'
import { mapCustomerProfile } from '../src/utils/customerProfile.js'
import { normalizeOrderDetail } from '../src/utils/orderDetail.js'

const reward = (key, condition, amount = 100, remaining = 100) => ({
  key,
  entry_id: Number(key.slice(1)),
  kind: 'referral_reward',
  amount,
  remaining,
  revoked: 0,
  created_at: '2026-12-10T10:00:00Z',
  description: 'مكافأة دعوة',
  referral: {
    id: 7,
    status: 'rewarded',
    status_label: 'مُنحت المكافأة',
    invitee: { id: 30, name: 'صديق', phone: '0912', is_deleted: false },
    invited_at: '2026-12-01T10:00:00Z',
    threshold: 1000,
    spend_at_reward: condition === 'met' ? 1100 : 0,
    spend_now: condition === 'not_met' ? 0 : 1100,
    condition,
    terms_min_spend: 1000,
    orders: [
      { id: 5, order_type: 'store', number: 'C-5', own_money: 600, cumulative: 600, before_reward: true, reached_threshold: false },
      { id: 6, order_type: 'store', number: 'C-6', own_money: 500, cumulative: 1100, before_reward: true, reached_threshold: true },
    ],
  },
})

test('the wallet page sits under the customer page', () => {
  assert.equal(customerWalletPath(12), '/users/customers/12/wallet')
  assert.equal(customerWalletPath('12'), '/users/customers/12/wallet')
  for (const id of [null, undefined, '', 0, -3, 'x']) assert.equal(customerWalletPath(id), null)
})

test('a source is unspent, partly spent or spent', () => {
  assert.equal(sourceState({ amount: 250, remaining: 250 }), 'full')
  assert.equal(sourceState({ amount: 250, remaining: 40 }), 'partial')
  assert.equal(sourceState({ amount: 250, remaining: 0 }), 'spent')
})

test('the sources add up to the balance, and the friend behind each reward comes along', () => {
  const w = mapCustomerWallet({
    customer: { id: 4, name: ' سامر ', phone: '0933', is_deleted: false },
    balance: 1400.1,
    credited: 1650.1,
    spent: 250,
    ledger_total: 1400.1,
    unexplained: 0,
    referral_min_spend: 1000,
    kinds: [{ kind: 'welcome_gift', count: 1, amount: 250, remaining: 0 }],
    sources: [
      { key: 'e1', entry_id: 1, kind: 'welcome_gift', amount: 250, remaining: 0, revoked: 0, description: '' },
      reward('e2', 'met', 100, 100.1),
      {
        key: 'x3',
        entry_id: null,
        kind: 'unexplained',
        amount: 1300,
        remaining: 1300,
        revoked: 0,
        created_at: null,
        description: '',
      },
    ],
    entries: [
      {
        id: 9,
        kind: 'order_payment',
        amount: -250,
        balance_after: 0,
        description: 'خصم',
        created_at: '2026-12-11T10:00:00Z',
        order: { id: 5, order_type: 'store', number: 'C-5', status: 'delivered' },
        gap: 0,
      },
    ],
  })
  assert.equal(w.customer.name, 'سامر')
  assert.equal(w.remainingTotal, 1400.1)
  const [, bonus, outside] = w.sources
  assert.equal(bonus.referral.invitee.id, 30)
  assert.equal(bonus.referral.condition, 'met')
  assert.deepEqual(
    bonus.referral.orders.map((o) => [o.number, o.reachedThreshold]),
    [
      ['C-5', false],
      ['C-6', true],
    ],
  )
  assert.equal(outside.entryId, null)
  assert.equal(outside.order, null)
  assert.deepEqual(w.entries[0].order, { id: 5, orderType: 'store', number: 'C-5', status: 'delivered' })
})

test('rewards given before the friend bought the threshold are counted apart', () => {
  const w = mapCustomerWallet({
    sources: [
      reward('e1', 'met'),
      reward('e2', 'not_met', 100, 40),
      reward('e3', 'met_later', 100, 0),
      { key: 'e4', kind: 'welcome_gift', amount: 250, remaining: 250 },
    ],
  })
  assert.deepEqual(referralSummary(w.sources), {
    count: 3,
    amount: 300,
    unmetCount: 2,
    unmetAmount: 200,
    unmetRemaining: 40,
  })
})

test('an empty answer maps to an empty wallet', () => {
  const w = mapCustomerWallet(undefined)
  assert.equal(w.balance, 0)
  assert.deepEqual([w.sources, w.entries, w.kinds], [[], [], []])
  assert.equal(w.remainingTotal, 0)
})

test('the customer page carries the balance, and the order its wallet payment', () => {
  assert.equal(mapCustomerProfile({ id: 1, wallet_balance: 1400 }).walletBalance, 1400)
  // An older backend sends no balance: shown as unknown, never as 0.
  assert.equal(mapCustomerProfile({ id: 1 }).walletBalance, null)
  assert.equal(mapCustomerProfile({ id: 1, wallet_balance: 0 }).walletBalance, 0)
  assert.equal(normalizeOrderDetail({ id: 3, wallet_amount_applied: 250 }).walletAmountApplied, 250)
  assert.equal(normalizeOrderDetail({ id: 3 }).walletAmountApplied, 0)
})

test('a server without the wallet route is told apart from an unknown customer', () => {
  assert.equal(isWalletRouteMissing({ status: 404, data: '<!doctype html><h1>Not Found</h1>' }), true)
  assert.equal(isWalletRouteMissing({ status: 404, data: { detail: 'العميل غير موجود' } }), false)
  assert.equal(isWalletRouteMissing({ status: 500, data: '' }), false)
  assert.equal(isWalletRouteMissing(null), false)
})

test('a credit that may have gone through is told apart from one that was refused', () => {
  // No answer at all, or the server broke after or before writing it.
  assert.equal(creditFailure({ status: undefined }), 'unknown')
  assert.equal(creditFailure(new Error('timeout')), 'unknown')
  assert.equal(creditFailure({ status: 502, data: '<html>' }), 'unknown')
  assert.equal(creditFailure({ status: 400, data: { detail: 'الحد الأقصى' } }), 'refused')
  assert.equal(creditFailure({ status: 422, data: { detail: 'x' } }), 'refused')
  assert.equal(creditFailure({ status: 404, data: { detail: 'العميل غير موجود' } }), 'refused')
  assert.equal(creditFailure({ status: 409, data: { detail: 'x' } }), 'recorded')
  assert.equal(creditFailure({ status: 404, data: '<!doctype html><h1>Not Found</h1>' }), 'unavailable')
})

test('a credit id is a UUID, also where crypto.randomUUID is missing (http)', () => {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  assert.match(newCreditRequestId(), uuid)
  Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true })
  try {
    assert.match(newCreditRequestId(), uuid)
    assert.notEqual(newCreditRequestId(), newCreditRequestId())
  } finally {
    // Its own method, on the prototype, shows again.
    delete crypto.randomUUID
  }
})
