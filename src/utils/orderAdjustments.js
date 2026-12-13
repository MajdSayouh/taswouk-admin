// «مبلغ إضافي» on a store order's e-invoice (owner, 2026-12-13).
//
// The owner asked for a dedicated field on the e-invoice to remove a product (the delete button on
// each line, already there) or to add an amount to the total, for products or requests that differ
// from the order and that the customer agreed to. Unlike «تغييرات الطلب» (reference only), these
// amounts move the money:
//
// * signed: + more, − less, never 0; the order never goes below zero on either side;
// * for whom, chosen per amount: «للتاجر» (a substitute the store handed over — the customer pays
//   it and the merchant is owed it) or «لتسوق» (a special request — the customer's alone);
// * written before delivery (pending to out for delivery), on local stores only;
// * a wrong one is voided with a reason, never deleted.
// The customer is notified, and the merchant when the amount is theirs.
//
// Backend: POST /api/orders/{order_id}/adjustments `{ description, amount, beneficiary }` and
// POST /api/orders/{order_id}/adjustments/{id}/void `{ reason }`, `order_id` being the store row
// (`stores[].order_id`). Each part carries `adjustment_amount`, `adjustments` and, for the admin,
// `adjustments_editable`; its `invoice` carries `merchant_adjustments`.

export const ADJUSTMENT_BENEFICIARIES = ['merchant', 'taswouk']
export const DESCRIPTION_MAX_LENGTH = 300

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

/** @param {unknown} value */
function person(value) {
  if (!value || typeof value !== 'object') return null
  const raw = /** @type {Record<string, unknown>} */ (value)
  return { id: raw.id ?? null, name: String(raw.name ?? '').trim() }
}

/**
 * @typedef {{
 *   id: number
 *   description: string
 *   amount: number
 *   beneficiary: 'merchant' | 'taswouk' | null
 *   createdAt: string | null
 *   createdBy: { id: unknown, name: string } | null
 *   voidedAt: string | null
 *   voidedBy: { id: unknown, name: string } | null
 *   voidReason: string
 *   live: boolean
 * }} OrderAdjustment
 */

/**
 * One adjustment as the API sends it (snake_case), or null when it is not one.
 * @param {unknown} raw
 * @returns {OrderAdjustment | null}
 */
export function normalizeAdjustment(raw) {
  if (!raw || typeof raw !== 'object') return null
  const r = /** @type {Record<string, unknown>} */ (raw)
  const id = toNumber(r.id)
  const amount = toNumber(r.amount)
  if (id == null || amount == null) return null
  const beneficiary = ADJUSTMENT_BENEFICIARIES.includes(String(r.beneficiary))
    ? /** @type {'merchant' | 'taswouk'} */ (String(r.beneficiary))
    : null
  const voidedAt = r.voided_at ? String(r.voided_at) : null
  return {
    id,
    description: String(r.description ?? ''),
    amount,
    beneficiary,
    createdAt: r.created_at ? String(r.created_at) : null,
    createdBy: person(r.created_by),
    voidedAt,
    voidedBy: person(r.voided_by),
    voidReason: String(r.void_reason ?? ''),
    live: voidedAt == null,
  }
}

/** @param {unknown} list */
export function normalizeAdjustments(list) {
  return (Array.isArray(list) ? list : [])
    .map(normalizeAdjustment)
    .filter((row) => row != null)
}

/**
 * @typedef {{
 *   orderId: number
 *   storeName: string
 *   status: string
 *   total: number
 *   adjustmentAmount: number
 *   merchantAdjustmentAmount: number
 *   adjustments: OrderAdjustment[]
 *   canEdit: boolean
 * }} AdjustmentPart
 */

/**
 * The store parts whose adjustments the admin reads: those with any (voided ones included) or that
 * can take one now (`canEdit`, the server's answer). A mall part, a merchant's view and a mock
 * preview have none.
 *
 * @param {ReturnType<typeof import('./orderDetail.js').normalizeOrderDetail> | null | undefined} detail
 * @param {{ isAdmin: boolean }} viewer
 * @returns {AdjustmentPart[]}
 */
export function adjustmentParts(detail, { isAdmin }) {
  if (!isAdmin || !detail || detail.isMock) return []
  const items = Array.isArray(detail.items) ? detail.items : []
  const declared = Array.isArray(detail.parts) ? detail.parts : []
  const parts =
    declared.length > 0
      ? declared
      : [
          {
            orderId: items.find((item) => item.orderId != null)?.orderId ?? detail.id ?? null,
            orderType: detail.orderType,
            sellerName: detail.storeName ?? '',
            status: detail.status,
            total: detail.total,
            adjustmentAmount: detail.adjustmentAmount ?? null,
            merchantAdjustmentAmount: detail.merchantAdjustmentAmount ?? null,
            adjustments: detail.adjustments ?? [],
            adjustmentsEditable: detail.adjustmentsEditable ?? false,
          },
        ]

  return parts
    .filter((part) => (part.orderType ?? 'store') === 'store' && part.orderId != null)
    .map((part) => ({
      orderId: Number(part.orderId),
      storeName: String(part.sellerName ?? ''),
      status: String(part.status ?? ''),
      total: toNumber(part.total) ?? 0,
      adjustmentAmount: toNumber(part.adjustmentAmount) ?? 0,
      merchantAdjustmentAmount: toNumber(part.merchantAdjustmentAmount) ?? 0,
      adjustments: Array.isArray(part.adjustments) ? part.adjustments : [],
      canEdit: Boolean(part.adjustmentsEditable),
    }))
    .filter((part) => part.canEdit || part.adjustments.length > 0)
}

/** The live adjustments' sum, in whole cents. @param {OrderAdjustment[]} rows */
export function liveAdjustmentTotal(rows) {
  return (Array.isArray(rows) ? rows : []).reduce((sum, row) => sum + (row.live ? cents(row.amount) : 0), 0) / 100
}

/** The parts' sums together, in whole cents. @param {AdjustmentPart[]} parts */
export function adjustmentSum(parts) {
  return (Array.isArray(parts) ? parts : []).reduce((sum, part) => sum + cents(part.adjustmentAmount ?? 0), 0) / 100
}

/**
 * Why a typed amount cannot be sent: `required`, `zero`, `precision` (more than 2 decimals), or
 * null. The sign comes from the direction the admin picked, so the amount itself is positive.
 * @param {unknown} value
 */
export function adjustmentAmountProblem(value) {
  const n = toNumber(value)
  if (n == null) return 'required'
  if (n <= 0) return 'zero'
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return 'precision'
  return null
}

/**
 * The signed amount sent to the server: `direction` is `increase` or `decrease`.
 * @param {number} amount - positive
 * @param {'increase' | 'decrease'} direction
 */
export function signedAdjustment(amount, direction) {
  const value = cents(Math.abs(Number(amount))) / 100
  return direction === 'decrease' ? -value : value
}

/**
 * What the customer would owe on the row once `amount` is written: its total moves by it, never
 * below 0 (a wallet or a deposit above the new due goes back to the wallet).
 * @param {number} total - the row's `total_amount`
 * @param {number} amount - signed
 */
export function dueWithAdjustment(total, amount) {
  return Math.max(0, cents(total) + cents(amount)) / 100
}

/**
 * `+2500.00` / `−1500.00`, as the invoice line reads (a real minus sign, left to right).
 * @param {number} amount
 */
export function signedMoney(amount) {
  const n = Number(amount)
  const sign = n < 0 ? '−' : '+'
  return `${sign}${Math.abs(n).toFixed(2)}`
}

/**
 * Whether the admin may void this one now: a live one, on a row that still takes adjustments.
 * @param {OrderAdjustment} row
 * @param {{ canEdit: boolean }} part
 */
export function canVoidAdjustment(row, part) {
  return Boolean(row?.live && part?.canEdit)
}
