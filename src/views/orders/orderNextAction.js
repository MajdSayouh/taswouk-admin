// «الإجراء التالي»: the one main button of an order row, and what goes in its «⋯» menu. Built on
// the rules the row already followed (accept, assign a driver, the delivery steps, cancel).
import { canAdminCancelOrder, canDeliverDirectly, nextDeliveryStatus } from '../../utils/orderFulfillment.js'

/** Statuses at which a driver can be assigned (AssignDeliverySchema). */
export const ASSIGN_DRIVER_STATUSES = new Set(['pending', 'confirmed', 'preparing'])

/**
 * @typedef {'accept' | 'assignDriver' | 'out_for_delivery' | 'delivered' | 'details'} OrderPrimaryAction
 * @typedef {'details' | 'deliverDirect' | 'cancel'} OrderMenuAction
 */

/** A real order the API knows (not a demo row). @param {{ id?: unknown, isMock?: boolean }} order */
export function isRealOrder(order) {
  const n = Number(order?.id)
  return Number.isInteger(n) && n > 0 && !order?.isMock
}

/**
 * - new → «قبول الطلب» (admins and sellers, as before)
 * - confirmed → «تعيين سائق» (admins: only they can assign)
 * - preparing → «جاري التوصيل», out for delivery → «تم التسليم» (admins)
 * - anything else → «التفاصيل»
 * @param {{ id?: unknown, status?: string, isMock?: boolean }} order
 * @param {{ isAdmin: boolean }} ctx
 * @returns {{ primary: OrderPrimaryAction, menu: OrderMenuAction[] }}
 */
export function getOrderActions(order, { isAdmin }) {
  const status = String(order?.status ?? '').toLowerCase()
  const real = isRealOrder(order)

  /** @type {OrderPrimaryAction} */
  let primary = 'details'
  if (real && status === 'pending') primary = 'accept'
  else if (real && isAdmin && status === 'confirmed') primary = 'assignDriver'
  else if (real && isAdmin && nextDeliveryStatus(status)) {
    primary = /** @type {OrderPrimaryAction} */ (nextDeliveryStatus(status))
  }

  /** @type {OrderMenuAction[]} */
  const menu = []
  if (primary !== 'details') menu.push('details')
  // Out for delivery already has «تم التسليم» as its main button.
  if (real && isAdmin && canDeliverDirectly(status) && primary !== 'delivered') menu.push('deliverDirect')
  if (real && isAdmin && canAdminCancelOrder(status)) menu.push('cancel')
  return { primary, menu }
}
