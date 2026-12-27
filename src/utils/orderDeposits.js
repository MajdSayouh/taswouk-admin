/**
 * «العربون» (owner, 2026-12-09): an amount the customer paid before delivery, recorded by an
 * admin on one store row while it is confirmed or preparing. It comes off what the driver
 * collects (the row's `total_amount`), the customer is notified, a wrong one is voided with a
 * reason (never deleted), and a cancelled order returns every live one to the Taswouk wallet —
 * one the accountants still have to confirm (`review`) only once they do, a refused one never.
 *
 * Since 2026-12-20 (Dana's request) it may come by hand of a delivery person, with their name
 * when known, or through a delivery company, with its name; the company's charge and its
 * waybill are written with it or later, when the waybill arrives, and change no amount. The
 * bank transfer is no longer offered (there is no bank); the old ones keep their label.
 *
 * Backend: GET/POST /api/orders/{order_id}/deposits and
 * POST /api/orders/{order_id}/deposits/{deposit_id}/void and …/shipping, where `order_id` is the store row
 * (`stores[].order_id` / `items[].order_id`), as for /items/remove and /items/add.
 */
import { isExternalPart } from './orderAddItems.js'

/** Part statuses a deposit may be recorded or voided in (not pending; not once the driver has it). */
export const DEPOSIT_STATUSES = new Set(['confirmed', 'preparing'])

/** The methods, in the order the form lists them. */
export const DEPOSIT_METHODS = /** @type {const} */ (['cash_office', 'courier', 'delivery_company', 'sham_cash'])
/** Recorded before 2026-12-20 and not offered since: only named. */
const RETIRED_DEPOSIT_METHODS = new Set(['bank_transfer'])
/** Methods with someone who brought the money: a name is asked with them. */
const CARRIER_METHODS = new Set(['courier', 'delivery_company'])
/** The method whose shipping cost and waybill are kept. */
export const DELIVERY_COMPANY = 'delivery_company'
export const DEPOSIT_CARRIER_MAX = 150

/** The receipt's size limit, as the backend's: 8 MB, under the front nginx's 10M cap on the whole request. */
export const DEPOSIT_RECEIPT_MAX_BYTES = 8 * 1024 * 1024
export const DEPOSIT_RECEIPT_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'pdf'])
export const DEPOSIT_RECEIPT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
/** For `<Upload accept>`. */
export const DEPOSIT_RECEIPT_ACCEPT = [
  ...[...DEPOSIT_RECEIPT_EXTENSIONS].map((ext) => `.${ext}`),
  ...DEPOSIT_RECEIPT_TYPES,
].join(',')

export const DEPOSIT_NOTE_MAX = 500

// In the lira or the dollar (owner, 2026-12-27: «أسمح بأن يكون الرعبون دولار او ليرة، في الحالتين احفظ
// معه التاريخ»). A dollar one counts on the order in SYP at the platform's rate when it is recorded,
// rounded to 0.1 as the server rounds every USD/SYP conversion (core.currency).
export const DEPOSIT_CURRENCIES = /** @type {const} */ (['SYP', 'USD'])
export const USD = 'USD'

/** @param {unknown} value */
function toNumber(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/** @param {number} value */
function cents(value) {
  return Math.round(Number(value) * 100)
}

/**
 * The most a new deposit may be: what is still due on the row (its `total_amount`, which
 * already has the live deposits taken off), in whole cents and never below zero.
 * @param {unknown} remaining
 */
export function depositMax(remaining) {
  const n = toNumber(remaining)
  if (n == null || n <= 0) return 0
  return cents(n) / 100
}

/**
 * Why an amount cannot be sent, or null: `required` (none, zero or less), `max` (more than is
 * still due) or `precision` (finer than a cent).
 * @param {unknown} amount
 * @param {unknown} max
 * @returns {'required' | 'max' | 'precision' | null}
 */
export function depositAmountProblem(amount, max) {
  const n = toNumber(amount)
  if (n == null || n <= 0) return 'required'
  if (Math.abs(n * 100 - cents(n)) > 1e-6) return 'precision'
  if (cents(n) > cents(depositMax(max))) return 'max'
  return null
}

/**
 * What `paid` dollars count on the order at `rate` (SYP per dollar), rounded to 0.1 as the server
 * does; null when either is missing.
 * @param {unknown} paid
 * @param {unknown} rate
 */
export function dollarsInLira(paid, rate) {
  const p = toNumber(paid)
  const r = toNumber(rate)
  if (p == null || r == null || p <= 0 || r <= 0) return null
  return Math.round(p * r * 10) / 10
}

/**
 * The most a dollar deposit may be: what is still due (SYP) over the rate, down to the cent so that
 * it never counts above it; 0 without a rate.
 * @param {unknown} remaining - SYP
 * @param {unknown} rate - SYP per dollar
 */
export function depositMaxInDollars(remaining, rate) {
  const max = depositMax(remaining)
  const r = toNumber(rate)
  if (max <= 0 || r == null || r <= 0) return 0
  return Math.floor((max / r) * 100 + 1e-9) / 100
}

/** A day as YYYY-MM-DD, or null. */
function isoDay(value) {
  const s = String(value ?? '').trim()
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null
}

/** @param {unknown} method */
export function isDepositMethod(method) {
  return DEPOSIT_METHODS.includes(/** @type {any} */ (method))
}

/** Whether the form asks who brought it, for this method. */
export function methodTakesCarrier(method) {
  return CARRIER_METHODS.has(String(method ?? ''))
}

/**
 * Why a shipping cost cannot be sent, or null: `invalid` (not a number, below zero) or
 * `precision` (finer than a cent). Empty is fine: the waybill may come later.
 * @param {unknown} cost
 * @returns {'invalid' | 'precision' | null}
 */
export function shippingCostProblem(cost) {
  if (cost == null || cost === '') return null
  const n = toNumber(cost)
  if (n == null || n < 0) return 'invalid'
  if (Math.abs(n * 100 - cents(n)) > 1e-6) return 'precision'
  return null
}

/**
 * Why a receipt cannot be attached, or null. The extension decides; a name without one falls
 * back on the file's type.
 * @param {{ name?: string, type?: string, size?: number } | null | undefined} file
 * @returns {'type' | 'size' | null}
 */
export function receiptProblem(file) {
  if (!file) return null
  const name = String(file.name ?? '')
  const dot = name.lastIndexOf('.')
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
  const typeOk = ext
    ? DEPOSIT_RECEIPT_EXTENSIONS.has(ext)
    : DEPOSIT_RECEIPT_TYPES.has(String(file.type ?? '').toLowerCase())
  if (!typeOk) return 'type'
  if (Number(file.size ?? 0) > DEPOSIT_RECEIPT_MAX_BYTES) return 'size'
  return null
}

/**
 * The multipart fields of POST …/deposits, in order: `amount` (2 decimals, in its currency),
 * `method`, then `currency` (only for the dollar: the lira is the server's default), `paid_on`
 * (YYYY-MM-DD), `carrier_name`, `shipping_cost`, `note` and `receipt` only when given, the
 * carrier's two only for a method that takes them (the form may still hold what was typed for
 * another one).
 * @param {{
 *   amount: unknown, method: string, currency?: string | null, paidOn?: string | null,
 *   carrierName?: string | null, shippingCost?: unknown, note?: string | null, receipt?: Blob | null
 * }} values
 * @returns {[string, string | Blob][]}
 */
export function depositFormFields({ amount, method, currency, paidOn, carrierName, shippingCost, note, receipt }) {
  const fields = /** @type {[string, string | Blob][]} */ ([
    ['amount', (cents(Number(amount)) / 100).toFixed(2)],
    ['method', String(method)],
  ])
  if (currency === USD) fields.push(['currency', USD])
  const day = isoDay(paidOn)
  if (day) fields.push(['paid_on', day])
  const name = cleanCarrierName(carrierName)
  if (name && methodTakesCarrier(method)) fields.push(['carrier_name', name])
  if (method === DELIVERY_COMPANY) fields.push(...shippingFormFields({ shippingCost }))
  const cleanNote = String(note ?? '').trim().slice(0, DEPOSIT_NOTE_MAX)
  if (cleanNote) fields.push(['note', cleanNote])
  if (receipt) fields.push(['receipt', receipt])
  return fields
}

/** One line, no outer spaces, at most the column's length. */
export function cleanCarrierName(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, DEPOSIT_CARRIER_MAX)
}

/**
 * The multipart fields of POST …/deposits/{id}/shipping: `shipping_cost` (2 decimals) and
 * `receipt`, the waybill, each only when given.
 * @param {{ shippingCost?: unknown, receipt?: Blob | null }} values
 * @returns {[string, string | Blob][]}
 */
export function shippingFormFields({ shippingCost, receipt }) {
  const fields = /** @type {[string, string | Blob][]} */ ([])
  if (shippingCost != null && shippingCost !== '') {
    fields.push(['shipping_cost', (cents(Number(shippingCost)) / 100).toFixed(2)])
  }
  if (receipt) fields.push(['receipt', receipt])
  return fields
}

/**
 * @param {Parameters<typeof depositFormFields>[0]} values
 * @returns {FormData}
 */
export function buildDepositFormData(values) {
  return toFormData(depositFormFields(values))
}

/**
 * @param {Parameters<typeof shippingFormFields>[0]} values
 * @returns {FormData}
 */
export function buildShippingFormData(values) {
  return toFormData(shippingFormFields(values))
}

/** @param {[string, string | Blob][]} fields */
function toFormData(fields) {
  const fd = new FormData()
  for (const [key, value] of fields) {
    if (typeof value === 'string') {
      fd.append(key, value)
    } else {
      const name = /** @type {{ name?: unknown }} */ (value).name
      fd.append(key, value, typeof name === 'string' && name ? name : 'receipt')
    }
  }
  return fd
}

/**
 * The method's label: the panel's own (owner's wording), else the server's `method_label`,
 * else the raw value.
 * @param {{ method?: string | null, methodLabel?: string | null }} deposit
 * @param {(key: string) => string} t
 */
export function depositMethodLabel(deposit, t) {
  const method = String(deposit?.method ?? '')
  if (isDepositMethod(method) || RETIRED_DEPOSIT_METHODS.has(method)) return t(`orders.deposits.methods.${method}`)
  return String(deposit?.methodLabel ?? '').trim() || method
}

/**
 * Voided (struck through; it no longer counts), refunded (a live one returned to the wallet
 * when the order was cancelled) or live.
 * @param {{ voidedAt?: unknown, refundedAt?: unknown }} deposit
 * @returns {'voided' | 'refunded' | 'live'}
 */
export function depositState(deposit) {
  if (deposit?.voidedAt) return 'voided'
  if (deposit?.refundedAt) return 'refunded'
  return 'live'
}

/**
 * Whether «إلغاء» shows on a deposit: an admin, a live one, and the row still confirmed or
 * preparing (the backend also refuses a cancelled or delivered order).
 * @param {{ voidedAt?: unknown, refundedAt?: unknown }} deposit
 * @param {{ isAdmin: boolean, status: string }} context
 */
export function canVoidDeposit(deposit, { isAdmin, status }) {
  return Boolean(isAdmin) && depositState(deposit) === 'live' && DEPOSIT_STATUSES.has(String(status ?? ''))
}

/**
 * Whether the shipping cost and the waybill can be written on a deposit: one through a
 * delivery company and not voided, in any stage of the order (the waybill may come after it
 * left or arrived).
 * @param {{ method?: string, voidedAt?: unknown }} deposit
 * @param {{ isAdmin: boolean }} context
 */
export function canWriteShipping(deposit, { isAdmin }) {
  return Boolean(isAdmin) && deposit?.method === DELIVERY_COMPANY && !deposit?.voidedAt
}

/** Only an http(s) link opens; anything else is dropped. */
function safeUrl(value) {
  const s = String(value ?? '').trim()
  return /^https?:\/\//i.test(s) ? s : null
}

/** `{ id, name }`, a bare name, or null. */
function person(value) {
  if (value == null || value === '') return null
  if (typeof value === 'object') {
    const v = /** @type {Record<string, unknown>} */ (value)
    const name = String(v.name ?? v.full_name ?? v.username ?? '').trim()
    return { id: v.id ?? null, name }
  }
  return { id: null, name: String(value) }
}

/**
 * @typedef {{
 *   id: number, amount: number, currency: string, paidAmount: number, rate: number | null,
 *   paidOn: string | null, method: string, methodLabel: string, carrierName: string,
 *   shippingCost: number | null, note: string,
 *   receiptUrl: string | null, recordedBy: { id: unknown, name: string } | null,
 *   recordedAt: string | null, voidedAt: string | null, voidedBy: { id: unknown, name: string } | null,
 *   voidReason: string, refundedAmount: number, refundedAt: string | null,
 *   review: string, reviewReason: string, state: 'voided' | 'refunded' | 'live'
 * }} OrderDeposit
 */

/**
 * GET …/deposits → numbers in place of the API's decimal strings, oldest first as sent.
 * `depositAmount` is the row's live sum; null when the server did not send it.
 * @param {unknown} data
 * @returns {{ depositAmount: number | null, results: OrderDeposit[] }}
 */
export function normalizeDeposits(data) {
  const raw = data && typeof data === 'object' ? /** @type {Record<string, any>} */ (data) : {}
  const rows = Array.isArray(raw.results) ? raw.results : Array.isArray(data) ? data : []
  return {
    depositAmount: toNumber(raw.deposit_amount),
    results: rows
      .filter((row) => row && toNumber(row.id) != null)
      .map((row) => {
        const deposit = {
          id: Number(row.id),
          amount: toNumber(row.amount) ?? 0,
          // What was paid, in what, at what rate, on what day (owner, 2026-12-27); `amount` is its
          // SYP. An older server sends none of them: the lira, its amount, its recording day.
          currency: row.currency === USD ? USD : 'SYP',
          paidAmount: toNumber(row.paid_amount) ?? toNumber(row.amount) ?? 0,
          rate: toNumber(row.rate),
          paidOn: isoDay(row.paid_on) ?? (row.recorded_at ? String(row.recorded_at).slice(0, 10) : null),
          method: String(row.method ?? ''),
          methodLabel: String(row.method_label ?? ''),
          carrierName: String(row.carrier_name ?? '').trim(),
          shippingCost: toNumber(row.shipping_cost),
          note: String(row.note ?? '').trim(),
          receiptUrl: safeUrl(row.receipt_url),
          recordedBy: person(row.recorded_by),
          recordedAt: row.recorded_at ? String(row.recorded_at) : null,
          voidedAt: row.voided_at ? String(row.voided_at) : null,
          voidedBy: person(row.voided_by),
          voidReason: String(row.void_reason ?? '').trim(),
          refundedAmount: toNumber(row.refunded_amount) ?? 0,
          refundedAt: row.refunded_to_wallet_at ? String(row.refunded_to_wallet_at) : null,
          review: String(row.review ?? ''),
          reviewReason: String(row.review_reason ?? '').trim(),
        }
        return { ...deposit, state: depositState(deposit) }
      }),
  }
}

/** The live deposits' sum, in whole cents. */
export function liveDepositTotal(deposits) {
  return (
    (Array.isArray(deposits) ? deposits : [])
      .filter((deposit) => depositState(deposit) === 'live')
      .reduce((sum, deposit) => sum + cents(deposit.amount ?? 0), 0) / 100
  )
}

/**
 * The accountants' word still missing on a live deposit, or their refusal, for its tag; null when
 * there is nothing to say (confirmed, or one that waits for no one).
 * @param {{ review?: string, voidedAt?: unknown, refundedAt?: unknown }} deposit
 * @returns {'waiting' | 'refused' | null}
 */
export function depositReviewTag(deposit) {
  const review = deposit?.review
  return depositState(deposit) === 'live' && (review === 'waiting' || review === 'refused') ? review : null
}

/**
 * What goes to the customer's wallet once the accountants confirm: on a cancelled order all that is
 * left of the waiting deposits, otherwise what is above the order since it got smaller while they waited.
 * @param {OrderDeposit[]} deposits
 * @param {{ status: string, depositAmount: number }} order — `depositAmount`: what the order counts of them
 */
export function heldDepositAmount(deposits, { status, depositAmount }) {
  const left = (rows) => rows.reduce((sum, row) => sum + cents(row.amount) - cents(row.refundedAmount ?? 0), 0)
  const live = deposits.filter((deposit) => depositState(deposit) === 'live')
  const waiting = left(live.filter((deposit) => deposit.review === 'waiting'))
  if (status === 'cancelled') return waiting / 100
  return Math.max(0, Math.min(waiting, left(live) - cents(depositAmount))) / 100
}

/**
 * @typedef {{
 *   orderId: number, storeName: string, status: string,
 *   remaining: number, depositAmount: number | null, canRecord: boolean
 * }} DepositPart
 */

/**
 * The store parts of an order that carry deposits, for an admin: a store row (`order_type`
 * 'store', so never a legacy mall row) with its own id, not an order of outside-shop links,
 * as «إضافة صنف» reads them, in every status. `canRecord` is whether «تسجيل عربون» shows
 * (confirmed or preparing); `remaining` is what the driver still collects (the part's
 * `total_amount`), which is also the most a new deposit may be; `depositAmount` is the live
 * deposits' sum as the cart sends it, null when it was not sent.
 *
 * @param {ReturnType<typeof import('./orderDetail.js').normalizeOrderDetail> | null | undefined} detail
 * @param {{ isAdmin: boolean }} viewer
 * @returns {DepositPart[]}
 */
export function depositParts(detail, { isAdmin }) {
  if (!isAdmin || !detail || detail.isMock) return []
  const items = Array.isArray(detail.items) ? detail.items : []
  const declared = Array.isArray(detail.parts) ? detail.parts : []
  const parts =
    declared.length > 0
      ? declared
      : [
          {
            orderId: items.find((item) => item.orderId != null)?.orderId ?? null,
            orderType: detail.orderType,
            sellerName: detail.storeName ?? '',
            status: detail.status,
            total: detail.total,
            depositAmount: detail.depositAmount ?? null,
          },
        ]
  const onlyPart = parts.length === 1

  return parts
    .filter((part) => {
      if (part.orderType !== 'store' || part.orderId == null) return false
      const lines = items.filter((item) => item.orderId != null && String(item.orderId) === String(part.orderId))
      return !isExternalPart(part, lines, onlyPart && Boolean(detail.isExternal))
    })
    .map((part) => {
      const status = String(part.status ?? '')
      return {
        orderId: Number(part.orderId),
        storeName: String(part.sellerName ?? ''),
        status,
        remaining: depositMax(part.total),
        depositAmount: toNumber(part.depositAmount),
        canRecord: DEPOSIT_STATUSES.has(status),
      }
    })
}

/** The parts «تسجيل عربون» shows for. */
export function recordableDepositParts(detail, viewer) {
  return depositParts(detail, viewer).filter((part) => part.canRecord)
}
