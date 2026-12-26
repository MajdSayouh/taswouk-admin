import * as orderService from '../../services/orderService.js'
import { createOrder } from '../../models/Order.js'
import { normalizeCancellationReason } from '../../utils/cancellationReason.js'
import { orderListMoney } from '../../utils/orderListAmounts.js'
import { isExternalOrderRaw, summarizePrimaryProductName } from '../../utils/externalOrder.js'
import { orderDriverFromApi } from './orderDriverFields.js'
import { aggregateOrderLines } from './orderLineStats.js'
import { mapLocalShipment } from '../../utils/localShipment.js'

export function normalizeOrderListItem(raw) {
  if (raw == null || typeof raw !== 'object') {
    return createOrder({ id: 'unknown', number: '—', customerName: '—', total: 0, status: 'pending' })
  }
  const r = raw
  const cid = r.customer_id ?? r.customerId ?? r.customer?.id
  const customerLabel =
    r.customer_name ?? r.customerName ?? (cid != null ? `Customer #${cid}` : '—')
  const items = Array.isArray(r.items) ? r.items : []
  const firstItem = items[0]
  const mallId = r.moll_id ?? r.mall_id ?? r.mollId ?? r.mallId ?? null
  const mallName = String(r.moll_name ?? r.mall_name ?? r.mollName ?? r.mallName ?? '').trim()
  const storeName = String(r.store_name ?? r.storeName ?? '').trim()
  // Backend order_type enum is only 'store' | 'mall' (see /api/orders/{order_id}).
  // "Grocery" orders are mall orders for grocery-category products — there is no
  // separate grocery order type.
  const orderType = String(
    r.order_type ?? r.orderType ?? (mallId != null || mallName ? 'mall' : storeName ? 'store' : ''),
  )
    .trim()
    .toLowerCase()
  const base = createOrder({
    id: String(r.id ?? r.order_id ?? ''),
    number: r.number ?? r.order_number ?? (r.id != null ? `#${r.id}` : '—'),
    customerName: customerLabel,
    customerId: cid ?? null,
    customerPhone:
      r.customer_phone ??
      r.customerPhone ??
      r.customer?.phone ??
      r.customer?.phone_number ??
      r.customer?.mobile ??
      '',
    total: Number(r.total ?? r.amount ?? r.grand_total ?? 0),
    status: (r.status ?? 'pending').toLowerCase(),
    createdAt: r.created_at ?? r.createdAt ?? new Date().toISOString(),
    deliveryUserId:
      r.delivery_user_id ??
      r.deliveryUserId ??
      r.driver_id ??
      r.delivery_user?.id ??
      r.assignment?.delivery_user_id ??
      undefined,
  })
  const driver = orderDriverFromApi(r)
  return {
    ...base,
    // Only if the API sends them (see orderDriverFields.js).
    deliveryUserName: driver.name,
    deliveryUserPhone: driver.phone,
    orderType,
    storeName,
    mallId,
    mallName,
    orderSourceName: orderType === 'mall' ? mallName : storeName,
    isExternal: isExternalOrderRaw(r),
    primaryProductName: summarizePrimaryProductName(items),
    itemCount: items.length,
    productImageUrl: firstItem?.product_image_url ?? null,
    couponCode: r.coupon_code != null ? String(r.coupon_code) : null,
    progressiveCouponCode:
      r.progressive_coupon_code != null ? String(r.progressive_coupon_code) : null,
    progressiveTierApplied:
      r.progressive_tier_applied != null ? Number(r.progressive_tier_applied) : null,
    discountAmount: Number(r.discount_amount ?? 0),
    // «وقت التسليم»: stamped by the server when the driver confirms delivery.
    // Empty for a split cart until every live part is delivered.
    deliveredAt: r.delivered_at ?? r.deliveredAt ?? null,
    // «تم الشحن» on an external order (see orderStage), and whether the server takes it now:
    // false for any other order, and from a server that does not know it.
    shippedAt: r.shipped_at ?? null,
    // «جدولة الطلب»: when the customer asked for it; null for now (see scheduledOrder.js).
    scheduledFor: r.scheduled_for ?? null,
    shippedEditable: Boolean(r.shipped_editable),
    // A local store's order (owner, 2026-12-26) is shipped with a company: marking it asks for the
    // company's name, and once shipped it carries the shipment.
    shipsByCompany: Boolean(r.ships_by_company),
    localShipment: mapLocalShipment(r.local_shipment),
    cancellationReason: normalizeCancellationReason(r.cancellation_reason),
    progressiveDiscountApplied: Number(r.progressive_discount_applied ?? 0),
    ...orderListMoney(r),
    // A cart split across sellers is one row here and several orders behind it.
    // `id` above names only the row the cart is numbered after, so anything that
    // writes has to go through `cartGroup` — or through a part's own `orderId`.
    cartGroup: String(r.cart_group ?? r.cartGroup ?? ''),
    isSplit: Boolean(r.is_split ?? r.isSplit),
    parts: (Array.isArray(r.stores) ? r.stores : []).map((part) => ({
      orderId: part.order_id ?? part.orderId ?? null,
      orderType: String(part.order_type ?? part.orderType ?? 'store')
        .trim()
        .toLowerCase(),
      sellerName: String(part.store_name ?? part.moll_name ?? '').trim(),
      status: String(part.status ?? '')
        .trim()
        .toLowerCase(),
      total: Number(part.total ?? 0),
      deliveredAt: part.delivered_at ?? part.deliveredAt ?? null,
      cancellationReason: normalizeCancellationReason(part.cancellation_reason),
    })),
  }
}

/**
 * Shared GET /api/orders/ list fetch — one cache entry for dashboard + orders page.
 * `lineStats`: the dashboard's «الأكثر طلباً», from the same response (see orderLineStats.js).
 * @returns {Promise<{ rows: ReturnType<typeof normalizeOrderListItem>[], lineStats: import('./orderLineStats.js').ProductOrderStat[] }>}
 */
export async function fetchOrdersList({ signal } = {}) {
  const data = await orderService.getOrders({ signal })
  const list = Array.isArray(data) ? data : []
  return { rows: list.map(normalizeOrderListItem), lineStats: aggregateOrderLines(list) }
}
