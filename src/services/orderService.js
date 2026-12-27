/**
 * Order Service — REST calls for orders.
 * @see https://test.taswouk.com/api/docs
 */
import { apiClient } from './apiClient.js'
import { cleanCancelReason } from '../utils/adminCancelReason.js'
import { buildDepositFormData, buildShippingFormData } from '../utils/orderDeposits.js'
import { shippedBody, shippingDetailsFields } from '../utils/localShipment.js'
import { realCustomerBody } from '../utils/realCustomer.js'

/** Lets the browser set the multipart boundary instead of a JSON content type. */
function multipartConfig() {
  return {
    transformRequest: [
      (body, headers) => {
        if (body instanceof FormData) {
          delete headers['Content-Type']
        }
        return body
      },
    ],
  }
}

/**
 * GET /api/orders/
 * @returns {Promise<unknown[]>}
 */
export async function getOrders(options = {}) {
  const { data } = await apiClient.get('/api/orders/', { signal: options.signal })
  return data
}

/**
 * GET /api/orders/{order_id}
 * @param {number | string} orderId
 * @param {'store' | 'mall'} [orderType] - Disambiguates order ids that collide across
 *   order sources. The backend returns "order id ambiguous" without it. Note: "grocery"
 *   orders are mall orders (grocery-category products sold via a moll) — pass 'mall'.
 * @returns {Promise<unknown>}
 */
export async function getOrderById(orderId, orderType) {
  const normalizedType = orderType === 'mall' ? 'mall' : orderType === 'store' ? 'store' : undefined
  const { data } = await apiClient.get(`/api/orders/${orderId}`, {
    params: normalizedType ? { order_type: normalizedType } : undefined,
  })
  return data
}

/**
 * GET /api/orders/{order_id}/supplier-sources — admin only. Merchant contact and product
 * link for lines from a supplier's store. `orderId` is a store row (`items[].order_id`).
 * @param {number} orderId
 * @returns {Promise<unknown[]>}
 */
export async function getOrderSupplierSources(orderId) {
  const { data } = await apiClient.get(`/api/orders/${orderId}/supplier-sources`)
  return Array.isArray(data) ? data : []
}

/**
 * GET /api/delivery/assignments for one order — its assignment (includes delivery_user_id). Without
 * the id the server answers with every live one and the latest finished.
 * @param {number} orderId
 * @param {'store' | 'mall' | null} [kind] — null when unknown: both orders of that number answer
 * @returns {Promise<unknown[]>}
 */
export async function getOrderAssignments(orderId, kind = null) {
  const { data } = await apiClient.get('/api/delivery/assignments', {
    params: { order_id: orderId, ...(kind ? { order_kind: kind } : {}) },
  })
  return Array.isArray(data) ? data : []
}

/**
 * POST /api/delivery/assign — admin assigns a delivery user to a **store** order (AssignDeliverySchema).
 * @see https://v2.taswouk.com/api/docs#/Delivery/delivery_api_assign_delivery
 *
 * Store and mall orders are disambiguated by *endpoint*, not by a request field — mall orders
 * must go through `assignMallDeliveryOrder` (`POST /api/delivery/assign-mall`) instead. Calling
 * this one for a mall order id can resolve against an unrelated store order sharing the same
 * numeric id, surfacing that other order's status in a "cannot assign order with status: X" error.
 *
 * @param {number} orderId
 * @param {number} deliveryUserId
 * @returns {Promise<unknown>}
 */
export async function assignDeliveryOrder(orderId, deliveryUserId) {
  const { data } = await apiClient.post('/api/delivery/assign', {
    order_id: orderId,
    delivery_user_id: deliveryUserId,
  })
  return data
}

/**
 * POST /api/delivery/assign-mall — admin assigns a delivery user to a **mall** order
 * (AssignMallDeliverySchema).
 * @see https://v2.taswouk.com/api/docs#/Delivery/delivery_api_assign_mall_delivery
 *
 * Field name is a best guess (`mall_order_id`), inferred from the sibling
 * `PATCH /api/delivery/mall-orders/{mall_order_id}/status` endpoint using that same param name —
 * not yet confirmed against the actual AssignMallDeliverySchema. If the backend rejects this
 * with a validation (422) error naming a different field, that's the one to fix here.
 *
 * @param {number} orderId
 * @param {number} deliveryUserId
 * @returns {Promise<unknown>}
 */
export async function assignMallDeliveryOrder(orderId, deliveryUserId) {
  const { data } = await apiClient.post('/api/delivery/assign-mall', {
    mall_order_id: orderId,
    delivery_user_id: deliveryUserId,
  })
  return data
}

/**
 * POST /api/delivery/offers/send-to-all — «إرسال لجميع السائقين» (admin, owner 2026-12-22): instead of
 * naming a driver, the order's cart is offered to every driver on shift for 30 minutes, and the first
 * to take it carries it. Store orders only.
 * @param {number} orderId
 * @returns {Promise<{ offer_id: number, order_ids: number[], recipients: number, seconds_left: number }>}
 */
export async function sendOrderToAllDrivers(orderId) {
  const { data } = await apiClient.post('/api/delivery/offers/send-to-all', { order_id: orderId })
  return data
}

/**
 * GET /api/delivery/offers/open — what is on offer to the drivers now and nobody took yet (admin):
 * the orders sent to all, and those offered on acceptance.
 * @returns {Promise<unknown[]>}
 */
export async function getOpenDeliveryOffers() {
  const { data } = await apiClient.get('/api/delivery/offers/open')
  return Array.isArray(data) ? data : []
}

/**
 * Routes to the correct assign endpoint for the order's type — store and mall orders are
 * disambiguated by endpoint on this backend, not by a shared request field.
 * @param {number} orderId
 * @param {number} deliveryUserId
 * @param {'store' | 'mall'} [orderType]
 * @returns {Promise<unknown>}
 */
export async function assignDeliveryOrderForType(orderId, deliveryUserId, orderType) {
  if (String(orderType).toLowerCase() === 'mall') {
    return assignMallDeliveryOrder(orderId, deliveryUserId)
  }
  return assignDeliveryOrder(orderId, deliveryUserId)
}

/**
 * PATCH /api/orders/{order_id}/status
 * @see https://test.taswouk.com/api/docs#/Orders/orders_api_update_order_status
 *
 * Customer push notifications are sent by the **backend** when this succeeds (FCM to the
 * customer’s registered devices). The dashboard only issues the status change; ensure your
 * API dispatches notify-on-status-change for each transition (confirmed, preparing, etc.).
 *
 * @param {number} orderId
 * @param {'pending' | 'confirmed' | 'preparing' | 'out_for_delivery' | 'delivered' | 'cancelled'} status
 * @param {'store' | 'mall'} [orderType]
 * @param {string} [reason] - Required by the backend when an admin cancels (non-empty, max 500).
 * @returns {Promise<unknown>}
 */
export async function updateOrderStatus(orderId, status, orderType = 'store', reason) {
  const normalizedType = String(orderType).toLowerCase() === 'mall' ? 'mall' : 'store'
  const { data } = await apiClient.patch(
    `/api/orders/${orderId}/status`,
    withReason({ status }, reason),
    { params: { order_type: normalizedType } },
  )
  return data
}

/** Adds the admin's cancel reason to a request body, only when one is given. */
function withReason(body, reason) {
  const text = cleanCancelReason(reason)
  return text ? { ...body, reason: text } : body
}

/**
 * PATCH /api/orders/cart/{cart_group}/status
 *
 * A cart split across sellers is several orders underneath the one row we show.
 * This moves every part the caller may move, so accepting the order accepts all
 * of it. Parts already in that status are skipped, so pressing twice is fine.
 *
 * @param {string} cartGroup
 * @param {'pending' | 'confirmed' | 'preparing' | 'out_for_delivery' | 'delivered' | 'cancelled'} status
 * @param {string} [reason] - Required by the backend when an admin cancels.
 * @returns {Promise<unknown>}
 */
export async function updateCartStatus(cartGroup, status, reason) {
  const { data } = await apiClient.patch(
    `/api/orders/cart/${cartGroup}/status`,
    withReason({ status }, reason),
  )
  return data
}

/**
 * Move an order exactly as this dashboard displays it.
 *
 * A split cart's header carries the id of the row the cart is *numbered* after,
 * not a row that stands for the whole thing — the other sellers' orders are in
 * `parts`. Sending the header id to the per-order endpoint moved one seller's
 * part and left the rest pending with no way to reach them from here; order
 * 1112 sat like that on 2026-09-17 while every press moved 1113 instead. So a
 * split cart goes to the cart endpoint, and a plain order keeps its old path.
 *
 * @param {{ id: string|number, orderType?: string, cartGroup?: string, isSplit?: boolean }} record
 * @param {'pending' | 'confirmed' | 'preparing' | 'out_for_delivery' | 'delivered' | 'cancelled'} status
 * @param {string} [reason] - Required by the backend when an admin cancels.
 * @returns {Promise<unknown>}
 */
export async function updateOrderStatusForRecord(record, status, reason) {
  const cartGroup = String(record?.cartGroup ?? record?.cart_group ?? '').trim()
  const isSplit = Boolean(record?.isSplit ?? record?.is_split)
  if (isSplit && cartGroup) {
    return updateCartStatus(cartGroup, status, reason)
  }
  return updateOrderStatus(Number(record?.id), status, record?.orderType, reason)
}

/**
 * POST /api/orders/{order_id}/items/remove — admin only.
 *
 * `orderId` is the store row the lines sit on (`items[].order_id`), not a split
 * cart's header id: a cart's lines span several rows. Removing every remaining
 * line cancels that row, which drops one store from the cart and leaves the
 * others running. Answers with the whole cart.
 *
 * @param {number} orderId
 * @param {number[]} itemIds
 * @param {string} [reason] - Required by the backend when the removal empties the row
 *   (which cancels it); ignored otherwise.
 * @returns {Promise<unknown>}
 */
export async function removeOrderItems(orderId, itemIds, reason) {
  const { data } = await apiClient.post(
    `/api/orders/${orderId}/items/remove`,
    withReason({ item_ids: itemIds }, reason),
  )
  return data
}

/**
 * GET /api/orders/{order_id}/items/addable — admin only. The products of that store row's
 * store that can be ordered now, at the customer's price in SYP («إضافة صنف»).
 * Answers 400 with an Arabic `detail` when the row cannot take additions.
 *
 * @param {number} orderId - the store row (`items[].order_id`), as for `removeOrderItems`
 * @param {{ search?: string, page?: number, pageSize?: number }} [query]
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<unknown>} `{ count, page, page_size, results }`
 */
export async function getAddableOrderItems(orderId, query = {}, options = {}) {
  const { data } = await apiClient.get(`/api/orders/${orderId}/items/addable`, {
    params: {
      search: String(query.search ?? '').trim(),
      page: query.page ?? 1,
      page_size: Math.min(query.pageSize ?? 20, 50),
    },
    signal: options.signal,
  })
  return data
}

/**
 * POST /api/orders/{order_id}/items/add — admin only. Adds 1–50 lines to one store row of
 * an order that is pending, confirmed or preparing; the server notifies the store and the
 * customer. Answers with the whole cart, like `removeOrderItems`.
 *
 * When a price rose above a line's `expected_price` it answers as checkout does: 409 with
 * `{ detail, code: 'PRICES_CHANGED', items }` (see `parsePricesChanged`).
 *
 * @param {number} orderId - the store row (`items[].order_id`)
 * @param {{ items: { product_id: number, variant_id: number | null, quantity: number,
 *   note: string | null, expected_price: number | null }[] }} body
 * @returns {Promise<unknown>}
 */
export async function addOrderItems(orderId, body) {
  const { data } = await apiClient.post(`/api/orders/${orderId}/items/add`, body)
  return data
}

/**
 * GET /api/orders/{order_id}/deposits — admin only («العربون»). Every deposit on that store
 * row, voided and refunded ones included, and the live sum.
 *
 * @param {number} orderId - the store row (`items[].order_id`), as for `removeOrderItems`
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<unknown>} `{ deposit_amount, results }`
 */
export async function getOrderDeposits(orderId, options = {}) {
  const { data } = await apiClient.get(`/api/orders/${orderId}/deposits`, { signal: options.signal })
  return data
}

/**
 * POST /api/orders/{order_id}/deposits — admin only, multipart. Records a deposit the customer
 * paid on a store row that is confirmed or preparing; the server takes it off what the driver
 * collects and notifies the customer. Answers with the whole cart, like `removeOrderItems`.
 * Answers 400 with an Arabic `detail` (more than is due, wrong stage, outside-shop order…).
 *
 * @param {number} orderId - the store row (`items[].order_id`)
 * @param {Parameters<typeof buildDepositFormData>[0]} values
 * @returns {Promise<unknown>}
 */
export async function recordOrderDeposit(orderId, values) {
  const { data } = await apiClient.post(
    `/api/orders/${orderId}/deposits`,
    buildDepositFormData(values),
    multipartConfig(),
  )
  return data
}

/**
 * POST /api/orders/{order_id}/deposits/{deposit_id}/void — admin only. A wrong deposit is
 * voided with a reason, never deleted; what the driver collects rises by its amount.
 * Answers with the whole cart.
 *
 * @param {number} orderId - the store row (`items[].order_id`)
 * @param {number} depositId
 * @param {string} reason - required
 * @returns {Promise<unknown>}
 */
export async function voidOrderDeposit(orderId, depositId, reason) {
  const { data } = await apiClient.post(`/api/orders/${orderId}/deposits/${depositId}/void`, {
    reason: cleanCancelReason(reason),
  })
  return data
}

/**
 * POST /api/orders/{order_id}/deposits/{deposit_id}/shipping — admin only, multipart. What the
 * delivery company charged and its waybill, either or both, on a deposit that came through one,
 * in any stage of the order. Changes no amount. Answers with the row's deposits, like the GET.
 *
 * @param {number} orderId - the store row (`items[].order_id`)
 * @param {number} depositId
 * @param {{ shippingCost?: number | null, receipt?: Blob | null }} values
 * @returns {Promise<unknown>}
 */
export async function recordDepositShipping(orderId, depositId, values) {
  const { data } = await apiClient.post(
    `/api/orders/${orderId}/deposits/${depositId}/shipping`,
    buildShippingFormData(values),
    multipartConfig(),
  )
  return data
}

/**
 * PATCH /api/orders/{order_id}/delivery-fee — admin only («قيمة التوصيل»). Writes what the
 * customer pays for delivery on one store row (SYP, 0 or more), added to what the driver
 * collects. Before delivery and on local stores only; 400 with an Arabic `detail` otherwise.
 * Answers with the whole cart, like `removeOrderItems`.
 *
 * @param {number} orderId - the store row (`stores[].order_id`)
 * @param {number} deliveryFee
 * @returns {Promise<unknown>}
 */
export async function setOrderDeliveryFee(orderId, deliveryFee) {
  const { data } = await apiClient.patch(`/api/orders/${orderId}/delivery-fee`, {
    delivery_fee: Number(deliveryFee).toFixed(2),
  })
  return data
}

/**
 * PATCH /api/orders/{order_id}/shipped — admin only («تم الشحن»). Marks an external order shipped,
 * or takes it back. From confirmation until delivery; 400 with an Arabic `detail` otherwise. Its
 * status does not change and the customer is not notified. Answers with the order.
 *
 * A local store's order (owner, 2026-12-26) is shipped with a company: `details.company` is
 * required, `details.shippingCost` optional. The whole cart is shipped and the customer is told
 * the company's name. Taking it back needs no details.
 *
 * @param {number} orderId
 * @param {boolean} shipped
 * @param {{ company: string, shippingCost?: number | null }} [details]
 * @returns {Promise<unknown>}
 */
export async function setOrderShipped(orderId, shipped, details) {
  const body = shipped && details ? shippedBody(details) : { shipped }
  const { data } = await apiClient.patch(`/api/orders/${orderId}/shipped`, body)
  return data
}

/**
 * POST /api/orders/{order_id}/real-customer — admin only («الزبون الفعلي», owner, 2026-12-27). On an
 * order the staff placed for a customer without internet: that customer's name (required) and
 * phone (optional), on the whole cart while a part of it is on its way; both empty take it off.
 * The driver reads it at the head of the order's note. Answers with the whole cart.
 *
 * @param {number} orderId
 * @param {{ name?: string, phone?: string }} values
 * @returns {Promise<unknown>}
 */
export async function setOrderRealCustomer(orderId, values) {
  const { data } = await apiClient.post(`/api/orders/${orderId}/real-customer`, realCustomerBody(values))
  return data
}

/**
 * POST /api/orders/{order_id}/shipping — admin only (owner, 2026-12-26). On a local order shipped
 * with a company: corrects the company's name, writes what it charged (SYP) or attaches its
 * waybill; only what is sent changes. In any stage, after delivery too; no amount of the order
 * changes. Answers with the whole cart.
 *
 * @param {number} orderId
 * @param {{ company?: string | null, shippingCost?: number | null, receipt?: Blob | null }} values
 * @returns {Promise<unknown>}
 */
export async function recordOrderShipping(orderId, values) {
  const fd = new FormData()
  for (const [key, value] of shippingDetailsFields(values)) {
    if (typeof value === 'string') fd.append(key, value)
    else fd.append(key, value, /** @type {{ name?: string }} */ (value).name || 'receipt')
  }
  const { data } = await apiClient.post(`/api/orders/${orderId}/shipping`, fd, multipartConfig())
  return data
}

/**
 * POST /api/orders/{order_id}/adjustments — admin only («مبلغ إضافي»). Writes one signed amount
 * on a store row's e-invoice for what was changed with the customer's consent: `merchant` (the
 * merchant is owed it too) or `taswouk` (the customer's alone). Before delivery and on local
 * stores only; 400 with an Arabic `detail` otherwise (or when it takes the order below zero).
 * Answers with the whole cart, like `removeOrderItems`.
 *
 * @param {number} orderId - the store row (`stores[].order_id`)
 * @param {{ description: string, amount: number, beneficiary: 'merchant' | 'taswouk' }} values
 * @returns {Promise<unknown>}
 */
export async function addOrderAdjustment(orderId, values) {
  const { data } = await apiClient.post(`/api/orders/${orderId}/adjustments`, {
    description: String(values.description ?? '').trim(),
    amount: Number(values.amount).toFixed(2),
    beneficiary: values.beneficiary,
  })
  return data
}

/**
 * POST /api/orders/{order_id}/adjustments/{adjustment_id}/void — admin only. A wrong amount is
 * voided with a reason, never deleted. Answers with the whole cart.
 *
 * @param {number} orderId - the store row (`stores[].order_id`)
 * @param {number} adjustmentId
 * @param {string} reason - required
 * @returns {Promise<unknown>}
 */
export async function voidOrderAdjustment(orderId, adjustmentId, reason) {
  const { data } = await apiClient.post(`/api/orders/${orderId}/adjustments/${adjustmentId}/void`, {
    reason: cleanCancelReason(reason),
  })
  return data
}
