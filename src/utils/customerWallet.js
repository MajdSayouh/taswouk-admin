/**
 * «رصيد العميل» (owner, 2026-12-15): where the money in a customer's Taswouk wallet came from and
 * how much of each source is still in it — GET /api/customers/{id}/wallet. Pure helpers behind
 * the page and the links to it (the customer page, and the wallet line of an order's invoice).
 *
 * The backend reads the wallet's ledger from the start: spending takes the oldest source first,
 * an order's refund goes back to the sources that order took, and a revoked referral reward is
 * taken from that reward first. What moved the balance outside the ledger is `unexplained`.
 */
import { customerPath } from './customerProfile.js'

/** Kinds of a wallet entry (backend `WalletTransaction.Kind`), and the backend's «outside the ledger». */
export const WALLET_KINDS = [
  'welcome_gift',
  'referral_reward',
  'deposit_refund',
  'order_refund',
  'admin_adjustment',
  'order_payment',
  'referral_revoke',
  'unexplained',
]

/**
 * The wallet page of a customer, or null when the id names no account.
 * @param {unknown} id
 */
export function customerWalletPath(id) {
  const base = customerPath(id)
  return base ? `${base}/wallet` : null
}

const num = (value) => {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? n : 0
}

/** Rounded to the cent, for sums that floats would leave at 0.30000000000000004. */
const cents = (value) => Math.round(num(value) * 100) / 100

/**
 * A 404 that is not the backend's «العميل غير موجود» (JSON `detail`) but a server without the
 * wallet route at all — the dashboard published before mjgrouptech/taswouk-v2.0.0#193 was deployed.
 * @param {any} err
 */
export function isWalletRouteMissing(err) {
  return err?.status === 404 && !(err?.data && typeof err.data === 'object' && err.data.detail)
}

/**
 * How much of a source is left: 'full' (untouched), 'partial', or 'spent'.
 * @param {{ amount: number, remaining: number }} source
 */
export function sourceState(source) {
  if (source.remaining <= 0) return 'spent'
  return source.remaining >= source.amount ? 'full' : 'partial'
}

/** @param {any} raw */
function mapOrder(raw) {
  if (!raw || raw.id == null) return null
  return {
    id: raw.id,
    orderType: String(raw.order_type ?? 'store'),
    number: String(raw.number ?? `#${raw.id}`),
    status: String(raw.status ?? ''),
  }
}

/** @param {any} raw */
function mapCustomer(raw) {
  return {
    id: raw?.id ?? null,
    name: String(raw?.name ?? '').trim(),
    phone: String(raw?.phone ?? ''),
    isDeleted: Boolean(raw?.is_deleted),
  }
}

/** @param {any} raw */
function mapReferral(raw) {
  if (!raw) return null
  return {
    id: raw.id,
    status: String(raw.status ?? ''),
    statusLabel: String(raw.status_label ?? ''),
    invitee: mapCustomer(raw.invitee),
    invitedAt: raw.invited_at ?? null,
    verifiedAt: raw.verified_at ?? null,
    phoneFirstTime: raw.phone_first_time ?? null,
    rewardRound: num(raw.reward_round),
    termsMinSpend: raw.terms_min_spend == null ? null : num(raw.terms_min_spend),
    threshold: num(raw.threshold),
    spendAtReward: num(raw.spend_at_reward),
    spendNow: num(raw.spend_now),
    // 'met' | 'met_later' | 'not_met' | 'no_threshold'
    condition: String(raw.condition ?? ''),
    orders: (raw.orders ?? []).map((o) => ({
      key: `${o.order_type}:${o.id}`,
      id: o.id,
      orderType: String(o.order_type ?? 'store'),
      number: String(o.number ?? `#${o.id}`),
      deliveredAt: o.delivered_at ?? null,
      ownMoney: num(o.own_money),
      cumulative: num(o.cumulative),
      beforeReward: Boolean(o.before_reward),
      reachedThreshold: Boolean(o.reached_threshold),
    })),
  }
}

/** @param {any} raw */
export function mapCustomerWallet(raw) {
  const sources = (raw?.sources ?? []).map((s) => ({
    key: String(s.key ?? s.entry_id),
    entryId: s.entry_id ?? null,
    kind: String(s.kind ?? ''),
    amount: num(s.amount),
    remaining: num(s.remaining),
    revoked: num(s.revoked),
    createdAt: s.created_at ?? null,
    description: String(s.description ?? ''),
    order: mapOrder(s.order),
    deposit: s.deposit
      ? {
          id: s.deposit.id,
          amount: num(s.deposit.amount),
          method: String(s.deposit.method ?? ''),
          methodLabel: String(s.deposit.method_label ?? ''),
          source: String(s.deposit.source ?? ''),
          recordedBy: String(s.deposit.recorded_by ?? ''),
          recordedAt: s.deposit.recorded_at ?? null,
          note: String(s.deposit.note ?? ''),
          voided: Boolean(s.deposit.voided),
        }
      : null,
    referral: mapReferral(s.referral),
  }))
  return {
    customer: mapCustomer(raw?.customer),
    balance: num(raw?.balance),
    credited: num(raw?.credited),
    spent: num(raw?.spent),
    ledgerTotal: num(raw?.ledger_total),
    unexplained: num(raw?.unexplained),
    referralMinSpend: num(raw?.referral_min_spend),
    kinds: (raw?.kinds ?? []).map((k) => ({
      kind: String(k.kind ?? ''),
      count: num(k.count),
      amount: num(k.amount),
      remaining: num(k.remaining),
    })),
    sources,
    // What is left of every source adds up to the balance.
    remainingTotal: cents(sources.reduce((sum, s) => sum + s.remaining, 0)),
    entries: (raw?.entries ?? []).map((e) => ({
      id: e.id,
      kind: String(e.kind ?? ''),
      amount: num(e.amount),
      balanceAfter: num(e.balance_after),
      description: String(e.description ?? ''),
      createdAt: e.created_at ?? null,
      order: mapOrder(e.order),
      gap: num(e.gap),
    })),
  }
}

/**
 * The referral rewards, summed the way the owner reads them: how many, how many met the purchase
 * threshold before they were given, and the total of those that did not.
 * @param {ReturnType<typeof mapCustomerWallet>['sources']} sources
 */
export function referralSummary(sources) {
  const rewards = sources.filter((s) => s.referral)
  const unmet = rewards.filter((s) => s.referral.condition !== 'met' && s.referral.condition !== 'no_threshold')
  return {
    count: rewards.length,
    amount: cents(rewards.reduce((sum, s) => sum + s.amount, 0)),
    unmetCount: unmet.length,
    unmetAmount: cents(unmet.reduce((sum, s) => sum + s.amount, 0)),
    unmetRemaining: cents(unmet.reduce((sum, s) => sum + s.remaining, 0)),
  }
}

/** The longest note the server keeps with a credit. */
export const CREDIT_NOTE_MAX = 500

/**
 * A new id for one credit. `crypto.randomUUID` exists on https and localhost only.
 * @returns {string} a version 4 UUID
 */
export function newCreditRequestId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

/**
 * What a failed credit means:
 * - 'unknown': no answer, or the server broke. The amount may be in the wallet already, so the
 *   same request id must go with the next try.
 * - 'recorded': the id was used with another amount or note, so an earlier try did go through.
 * - 'unavailable': a server without the route.
 * - 'refused': nothing was added, and the server says why.
 * @param {any} err
 */
export function creditFailure(err) {
  if (err?.status === 409) return 'recorded'
  if (isWalletRouteMissing(err)) return 'unavailable'
  return err?.status >= 400 && err.status < 500 ? 'refused' : 'unknown'
}
