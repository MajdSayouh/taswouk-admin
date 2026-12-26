/**
 * «جدولة الطلب» (owner, 2026-12-26): the time the customer asked the store to start on the
 * order, `scheduled_for` on every order row; null for an order for now. One time per cart.
 */
import { parseInstant } from './deliveryTime.js'

/**
 * The time as the customer picked it: the stores' clock, whatever this device is set to.
 * @param {unknown} value
 * @param {string} language
 * @returns {string} '' when the order is for now
 */
export function formatScheduledFor(value, language) {
  const at = parseInstant(value)
  if (!at) return ''
  return new Intl.DateTimeFormat(String(language).startsWith('ar') ? 'ar-SY-u-nu-latn' : 'en-GB', {
    timeZone: 'Asia/Damascus',
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(at)
}
