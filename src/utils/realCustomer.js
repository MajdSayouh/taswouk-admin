// «الزبون الفعلي» (owner, 2026-12-27, Nagham's ask): an order the staff placed from their own account
// for a customer without internet names the customer it is really for. The name is required and the
// phone optional; every admin writes it on the whole cart until it is delivered. The driver reads
// it at the head of the order's note. Both empty take it off.

/**
 * @typedef {{ name: string, phone: string | null }} RealCustomer
 */

/** The longest name the server keeps. */
export const NAME_MAX = 100
export const PHONE_DIGITS_MIN = 6
export const PHONE_DIGITS_MAX = 15

/** Arabic-Indic and Eastern Arabic-Indic (Persian) digits, read as 0-9, as the server reads them. */
const DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' }
const PHONE = new RegExp(`^\\+?\\d{${PHONE_DIGITS_MIN},${PHONE_DIGITS_MAX}}$`)

/**
 * The server's `real_customer`, or null when none was written.
 * @param {unknown} raw
 * @returns {RealCustomer | null}
 */
export function mapRealCustomer(raw) {
  if (!raw || typeof raw !== 'object') return null
  const r = /** @type {Record<string, unknown>} */ (raw)
  const name = cleanName(r.name)
  if (!name) return null
  const phone = String(r.phone ?? '').trim()
  return { name, phone: phone || null }
}

/** One line, single spaces, as the server keeps it. @param {unknown} value */
export function cleanName(value) {
  return String(value ?? '').split(/\s+/).filter(Boolean).join(' ')
}

/** Digits (a leading + kept), Arabic digits read, spaces, dashes, brackets and dots dropped. @param {unknown} value */
export function cleanPhone(value) {
  return String(value ?? '')
    .replace(/[٠-٩۰-۹]/g, (d) => DIGITS[/** @type {keyof typeof DIGITS} */ (d)])
    .replace(/[\s\-().]/g, '')
}

/**
 * Why these cannot be sent, or null. Both empty is fine: it takes the name off.
 * @param {{ name?: unknown, phone?: unknown }} values
 * @returns {'nameRequired' | 'nameTooLong' | 'phoneInvalid' | null}
 */
export function realCustomerProblem({ name, phone }) {
  const cleanedName = cleanName(name)
  const cleanedPhone = cleanPhone(phone)
  if (cleanedName.length > NAME_MAX) return 'nameTooLong'
  if (cleanedPhone && !PHONE.test(cleanedPhone)) return 'phoneInvalid'
  if (cleanedPhone && !cleanedName) return 'nameRequired'
  return null
}

/**
 * The body of `POST /api/orders/{id}/real-customer`.
 * @param {{ name?: unknown, phone?: unknown }} values
 * @returns {{ name: string, phone: string }}
 */
export function realCustomerBody({ name, phone }) {
  return { name: cleanName(name), phone: cleanPhone(phone) }
}
