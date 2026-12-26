// «الإجراء التالي»: the one main button of an order row, and what goes in its «⋯» menu. Built on
// the rules the row already followed (accept, assign a driver, the delivery steps, cancel).
import {
  SHIPPED_STAGE,
  canAdminCancelOrder,
  canDeliverDirectly,
  nextDeliveryStatus,
  orderStage,
} from '../../utils/orderFulfillment.js'

/** Statuses at which a driver can be assigned (AssignDeliverySchema). */
export const ASSIGN_DRIVER_STATUSES = new Set(['pending', 'confirmed', 'preparing'])

/** Of those, the ones the order can be offered to every driver at (delivery/offers.py). */
export const SEND_TO_ALL_STATUSES = new Set(['confirmed', 'preparing'])

/**
 * @typedef {'accept' | 'assignDriver' | 'out_for_delivery' | 'shipped' | 'delivered' | 'details'} OrderPrimaryAction
 * @typedef {'details' | 'markShipped' | 'deliverDirect' | 'undoShipped' | 'cancel'} OrderMenuAction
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
 * - an external order has «تم الشحن» in between: out for delivery → «تم الشحن» → «تم التسليم».
 *   Before that it is in the menu, as its goods may be shipped before a driver has them.
 * - a local store's order (owner, 2026-12-26) has «تم الشحن» in the menu while it is on its way,
 *   for one sent with a shipping company; once shipped, «تم التسليم» is next.
 * - anything else → «التفاصيل»
 * @param {{ id?: unknown, status?: string, isMock?: boolean, shippedAt?: string | null, shippedEditable?: boolean, shipsByCompany?: boolean }} order
 * @param {{ isAdmin: boolean }} ctx
 * @returns {{ primary: OrderPrimaryAction, menu: OrderMenuAction[] }}
 */
export function getOrderActions(order, { isAdmin }) {
  const status = String(order?.status ?? '').toLowerCase()
  const real = isRealOrder(order)
  const shipped = orderStage(order) === SHIPPED_STAGE
  // The server says which orders take it, and when.
  const shippedEditable = real && isAdmin && Boolean(order?.shippedEditable)

  /** @type {OrderPrimaryAction} */
  let primary = 'details'
  if (real && status === 'pending') primary = 'accept'
  else if (real && isAdmin && shipped) primary = 'delivered'
  // A local order out with a driver is delivered next; its «تم الشحن» stays in the menu.
  else if (shippedEditable && status === 'out_for_delivery' && !order?.shipsByCompany) {
    primary = SHIPPED_STAGE
  }
  else if (real && isAdmin && status === 'confirmed') primary = 'assignDriver'
  else if (real && isAdmin && nextDeliveryStatus(status)) {
    primary = /** @type {OrderPrimaryAction} */ (nextDeliveryStatus(status))
  }

  /** @type {OrderMenuAction[]} */
  const menu = []
  if (primary !== 'details') menu.push('details')
  if (shippedEditable && !shipped && primary !== SHIPPED_STAGE) menu.push('markShipped')
  // Out for delivery already has «تم التسليم» as its main button, unless «تم الشحن» took its place.
  if (
    real &&
    isAdmin &&
    (canDeliverDirectly(status) || primary === SHIPPED_STAGE) &&
    primary !== 'delivered'
  ) {
    menu.push('deliverDirect')
  }
  if (shippedEditable && shipped) menu.push('undoShipped')
  if (real && isAdmin && canAdminCancelOrder(status)) menu.push('cancel')
  return { primary, menu }
}
