// How an amount is written on an order's statement: in new Syrian pounds, as the server keeps
// them, and in old ones, which the staff still reckon in (100 old = 1 new).
import { signedMoney } from './orderAdjustments.js'

export const OLD_LIRA_PER_NEW = 100

/** «−250.00 SYP»: a line added to or taken off a sum shows its sign, 0 shows none. */
export function moneyText(amount, signed = false) {
  if (amount !== 0 && (signed || amount < 0)) return `${signedMoney(amount)} SYP`
  return `${amount.toFixed(2)} SYP`
}

/** 6194 (new) as «619,400» (old). @param {number} amount */
export function oldLiraText(amount) {
  const old = Math.round(Number(amount) * OLD_LIRA_PER_NEW)
  return `${old < 0 ? '−' : ''}${Math.abs(old).toLocaleString('en-US')}`
}
