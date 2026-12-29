/**
 * Normalize order detail payloads (GET /api/orders/{id} and list rows).
 */
import { normalizeCancellationReason } from './cancellationReason.js'
import { mapDeliveryRating } from './deliveryRating.js'
import { mapLocalShipment } from './localShipment.js'
import { mapRealCustomer } from './realCustomer.js'
import { normalizeAdjustments } from './orderAdjustments.js'
import { isExternalOrderRaw } from './externalOrder.js'
import { normalizeCustomerNote } from './customerNotes.js'
import { normalizeDeliveryZone } from './orderDeliveryFee.js'

function firstNonEmpty(...candidates) {
  for (const c of candidates) {
    if (c == null) continue
    const s = typeof c === 'string' ? c : String(c)
    if (s.trim()) return s
  }
  return ''
}

/**
 * @param {unknown} lat
 * @param {unknown} lng
 */
export function isValidGeoCoord(lat, lng) {
  const la = Number(lat)
  const lo = Number(lng)
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return false
  if (la === 0 && lo === 0) return false
  if (Math.abs(la) > 90 || Math.abs(lo) > 180) return false
  return true
}

/**
 * @param {unknown} raw
 * @returns {{ lat: number; lng: number } | null}
 */
export function coordsFromLatLng(raw) {
  if (raw == null || typeof raw !== 'object') return null
  const r = /** @type {Record<string, unknown>} */ (raw)
  const lat = r.latitude ?? r.lat
  const lng = r.longitude ?? r.lng ?? r.lon
  if (!isValidGeoCoord(lat, lng)) return null
  return { lat: Number(lat), lng: Number(lng) }
}

/**
 * Best-effort driver GPS from API payloads (supports future/extra backend fields).
 * @param {unknown} raw
 * @returns {{ lat: number; lng: number } | null}
 */
export function extractDriverLocation(raw) {
  if (raw == null || typeof raw !== 'object') return null
  const r = /** @type {Record<string, unknown>} */ (raw)
  const nested =
    r.delivery_user && typeof r.delivery_user === 'object'
      ? /** @type {Record<string, unknown>} */ (r.delivery_user)
      : null

  const lat =
    r.driver_latitude ??
    r.driverLatitude ??
    r.delivery_user_latitude ??
    r.delivery_latitude ??
    r.current_latitude ??
    r.last_latitude ??
    nested?.latitude ??
    nested?.lat

  const lng =
    r.driver_longitude ??
    r.driverLongitude ??
    r.delivery_user_longitude ??
    r.delivery_longitude ??
    r.current_longitude ??
    r.last_longitude ??
    nested?.longitude ??
    nested?.lng ??
    nested?.lon

  if (!isValidGeoCoord(lat, lng)) return null
  return { lat: Number(lat), lng: Number(lng) }
}

/**
 * @param {unknown} raw
 */
/** A number, or null when the field is absent. */
function optionalNumber(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/**
 * «مبلغ إضافي» given to the merchant(s), from the invoice(s): a single row's own invoice, or the
 * sum over a cart's parts. Null when no invoice says (a customer's view).
 * @param {Record<string, any>} r
 */
function merchantAdjustmentsOf(r) {
  const stores = Array.isArray(r.stores) ? r.stores : []
  const parts = stores
    .map((part) => optionalNumber(part?.invoice?.merchant_adjustments))
    .filter((value) => value != null)
  if (parts.length > 0) return Math.round(parts.reduce((sum, value) => sum + value * 100, 0)) / 100
  return optionalNumber(r.invoice?.merchant_adjustments)
}

/**
 * A store row's e-invoice, the part of it the merchant reads (backend `orders.invoice`). Null for a
 * row without one: an outside-shop order, a legacy mall order.
 * @param {any} invoice
 */
function normalizeInvoice(invoice) {
  if (!invoice || typeof invoice !== 'object') return null
  const storeTotal = optionalNumber(invoice.store_total)
  if (storeTotal == null) return null
  const merchantFee = optionalNumber(invoice.merchant_fee) ?? 0
  const merchantAdjustments = optionalNumber(invoice.merchant_adjustments) ?? 0
  return {
    storeTotal,
    storeGross: optionalNumber(invoice.store_gross) ?? storeTotal + merchantFee - merchantAdjustments,
    merchantFee,
    merchantFeePercent: optionalNumber(invoice.merchant_fee_percent),
    merchantAdjustments,
  }
}

export function normalizeOrderDetail(raw) {
  if (raw == null || typeof raw !== 'object') {
    return null
  }
  const r = /** @type {Record<string, unknown>} */ (raw)
  const id = String(r.id ?? r.order_id ?? '')
  const itemsRaw = Array.isArray(r.items) ? r.items : []
  const items = itemsRaw.map((item, idx) => {
    const row = item && typeof item === 'object' ? /** @type {Record<string, unknown>} */ (item) : {}
    const nestedProduct =
      row.product && typeof row.product === 'object'
        ? /** @type {Record<string, unknown>} */ (row.product)
        : null
    const attrs = Array.isArray(row.variant_attributes) ? row.variant_attributes : []
    const attrLabel = attrs
      .map((a) => {
        if (a && typeof a === 'object') {
          const o = /** @type {Record<string, unknown>} */ (a)
          const k = firstNonEmpty(
            o.attribute_key_ar,
            o.attribute_key,
            o.name,
            o.key,
            o.label,
          )
          const v = firstNonEmpty(o.value_ar, o.value_en, o.value, o.val)
          if (k && v) return `${k}: ${v}`
        }
        return ''
      })
      .filter(Boolean)
      .join(' · ')
    // Mall/grocery order items don't currently echo product_id from the backend (only a name +
    // price snapshot) — fall back to moll_product_id in case that ever becomes the field used.
    const productId = row.product_id ?? row.moll_product_id ?? null
    return {
      key: `${String(productId ?? row.variant_id ?? 'item')}:${idx}`,
      // The line's own id and the store row it sits on — what removing it
      // addresses. Legacy mall lines carry neither and cannot be removed singly.
      itemId: row.id ?? null,
      orderId: row.order_id ?? null,
      productId,
      variantId: row.variant_id ?? null,
      productName: String(row.product_name ?? row.name ?? nestedProduct?.name ?? '—'),
      productImageUrl: firstNonEmpty(
        row.product_image_url,
        row.product_image,
        row.image_url,
        row.image,
        nestedProduct?.product_image_url,
        nestedProduct?.image_url,
        nestedProduct?.image,
      ),
      variantSku: row.variant_sku != null ? String(row.variant_sku) : null,
      variantAttributes: attrLabel,
      productPrice: Number(row.product_price ?? row.price ?? 0),
      // Admin only: the unit price at the store's own prices, before a subscription fee the
      // customer pays («رسم الاشتراك»). `productPrice` is the customer's price. Null for anyone else.
      storePrice: optionalNumber(row.store_price),
      // Admin only: no subscription fee was taken on this line («استثناء من نسبة التطبيق»).
      feeExempt: row.fee_exempt === true,
      quantity: Number(row.quantity ?? 0),
      lineTotal: Number(row.line_total ?? row.lineTotal ?? 0),
      // External-store items (product_source: 'store') have no product_id — the backend gives a
      // direct link to the item on the external site (e.g. AliExpress) instead.
      productSource: firstNonEmpty(row.product_source, row.productSource) || null,
      productExternalUrl: firstNonEmpty(row.product_external_url, row.productExternalUrl) || null,
      // The customer's note on this line («بدون كتشب») — restaurant items only. '' when none.
      note: normalizeCustomerNote(row.note),
    }
  })

  const deliveryRaw =
    r.delivery_user_id ??
    r.deliveryUserId ??
    r.driver_id ??
    (r.delivery_user && typeof r.delivery_user === 'object'
      ? /** @type {Record<string, unknown>} */ (r.delivery_user).id
      : undefined)

  const customer =
    r.customer && typeof r.customer === 'object'
      ? /** @type {Record<string, unknown>} */ (r.customer)
      : null

  const mallId = r.moll_id ?? r.mall_id ?? r.mollId ?? r.mallId ?? null
  const mallName = firstNonEmpty(r.moll_name, r.mall_name, r.mollName, r.mallName)
  const storeName = firstNonEmpty(r.store_name, r.storeName)
  // Backend order_type enum is only 'store' | 'mall' (see /api/orders/{order_id}).
  // "Grocery" orders are mall orders for grocery-category products — there is no
  // separate grocery order type.
  const orderType = firstNonEmpty(
    r.order_type,
    r.orderType,
    mallId != null || mallName ? 'mall' : storeName ? 'store' : '',
  ).toLowerCase()

  return {
    id,
    number: String(r.number ?? r.order_number ?? (id ? `#${id}` : '—')),
    storeId: r.store_id ?? r.storeId ?? null,
    storeName,
    // The store's section (`syrian`, `pharmacy`, `global`…) — local ones take change notes.
    storeType: String(r.store_type ?? r.storeType ?? '')
      .trim()
      .toLowerCase(),
    mallId,
    mallName,
    orderType,
    orderSourceName: orderType === 'mall' ? mallName : storeName,
    customerId: r.customer_id ?? r.customerId ?? customer?.id ?? null,
    customerName: String(
      r.customer_name ?? r.customerName ?? (r.customer_id != null ? `Customer #${r.customer_id}` : '—'),
    ),
    customerPhone: firstNonEmpty(
      r.customer_phone,
      r.customerPhone,
      customer?.phone,
      customer?.phone_number,
      customer?.mobile,
    ),
    status: String(r.status ?? r.order_status ?? 'pending').toLowerCase(),
    couponCode: r.coupon_code != null ? String(r.coupon_code) : null,
    discountPercent: Number(r.discount_percent ?? 0),
    subtotal: Number(r.subtotal ?? 0),
    discountAmount: Number(r.discount_amount ?? 0),
    progressiveCouponCode:
      r.progressive_coupon_code != null ? String(r.progressive_coupon_code) : null,
    progressiveTierApplied:
      r.progressive_tier_applied != null ? Number(r.progressive_tier_applied) : null,
    progressiveDiscountApplied: Number(r.progressive_discount_applied ?? 0),
    total: Number(r.total ?? r.amount ?? 0),
    // «رصيد التطبيق»: what the customer's Taswouk wallet paid, already taken off `total` (a cart
    // sends the sum of its parts). Not cash: the deposit is `depositAmount`.
    walletAmountApplied: Number(r.wallet_amount_applied ?? 0),
    // Admin only («العربون»): what the customer paid ahead, already taken off `total`.
    depositAmount: optionalNumber(r.deposit_amount),
    // «قيمة التوصيل»: inside `total`; null for a merchant. `deliveryFeeEditable` is the admin's
    // (a single row read with `?split=true`; a cart's parts carry their own).
    deliveryFee: optionalNumber(r.delivery_fee),
    deliveryFeeEditable: Boolean(r.delivery_fee_editable),
    // «مبلغ إضافي» (owner, 2026-12-13): inside `total`. A single row (`?split=true`) carries its
    // own list and switch; a cart, the sum here and each part's below. The merchant's part of it is
    // the invoice's `merchant_adjustments` (inside «المستحق للتاجر»).
    adjustmentAmount: optionalNumber(r.adjustment_amount),
    merchantAdjustmentAmount: merchantAdjustmentsOf(r),
    invoice: normalizeInvoice(r.invoice),
    adjustments: normalizeAdjustments(r.adjustments),
    adjustmentsEditable: Boolean(r.adjustments_editable),
    // Admin only («رسم الاشتراك»): the basket at store prices, the fee deducted from merchants and
    // Taswouk's take from the fee, before discounts. Null when the backend did not send them
    // (non-admin viewers, legacy mall rows).
    storeSubtotal: optionalNumber(r.store_subtotal),
    contractAmount: optionalNumber(r.contract_amount),
    merchantFee: optionalNumber(r.merchant_fee),
    addressText: String(r.address_text ?? r.address ?? '—'),
    deliveryZone: normalizeDeliveryZone(r.delivery_zone),
    // «ملاحظات العميل»: what the customer wrote at checkout, and their choice for a missing item
    // (a `DELIVERY_INSTRUCTIONS` code). '' when they said nothing.
    note: normalizeCustomerNote(r.note),
    deliveryInstruction: normalizeCustomerNote(r.delivery_instruction),
    destination: coordsFromLatLng(r),
    deliveryUserId:
      deliveryRaw != null && String(deliveryRaw).trim() !== '' ? String(deliveryRaw) : null,
    driverLocation: extractDriverLocation(r),
    items,
    createdAt: String(r.created_at ?? r.createdAt ?? ''),
    deliveredAt: r.delivered_at ?? r.deliveredAt ?? null,
    // «تم الشحن» on an external order, and whether an admin may write or take it back now.
    shippedAt: r.shipped_at ?? null,
    // «جدولة الطلب»: when the customer asked for it; null for now (see scheduledOrder.js).
    scheduledFor: r.scheduled_for ?? null,
    shippedEditable: Boolean(r.shipped_editable),
    // A local store's order (owner, 2026-12-26) is shipped with a company: marking it asks for the
    // company's name, and once shipped it carries the shipment.
    shipsByCompany: Boolean(r.ships_by_company),
    localShipment: mapLocalShipment(r.local_shipment),
    // «الزبون الفعلي» (owner, 2026-12-27): the customer the staff ordered for, and whether an admin
    // may still write it (a part of the cart on its way). The admin's alone.
    realCustomer: mapRealCustomer(r.real_customer),
    realCustomerEditable: Boolean(r.real_customer_editable),
    // «تقييم التوصيل»: on a single row; a cart's parts carry their own.
    deliveryRating: mapDeliveryRating(r.delivery_rating),
    cancellationReason: normalizeCancellationReason(r.cancellation_reason),
    isMock: Boolean(r.isMock),
    isExternal: isExternalOrderRaw(r),
    // A cart split across sellers arrives as one order with everyone's lines in
    // `items`, which is why a seller's product can look like it wandered in from
    // somewhere else. `parts` is who actually owns what, and each carries the id
    // a status change has to address — `id` above names only the row the cart is
    // numbered after.
    cartGroup: String(r.cart_group ?? r.cartGroup ?? ''),
    isSplit: Boolean(r.is_split ?? r.isSplit),
    parts: (Array.isArray(r.stores) ? r.stores : []).map((part) => ({
      orderId: part.order_id ?? part.orderId ?? null,
      orderType: String(part.order_type ?? part.orderType ?? 'store')
        .trim()
        .toLowerCase(),
      sellerName: String(part.store_name ?? part.moll_name ?? '').trim(),
      storeType: String(part.store_type ?? part.storeType ?? '')
        .trim()
        .toLowerCase(),
      status: String(part.status ?? '')
        .trim()
        .toLowerCase(),
      // The row's `total_amount`: what the driver collects, after any deposit.
      total: Number(part.total ?? 0),
      depositAmount: optionalNumber(part.deposit_amount),
      deliveryFee: optionalNumber(part.delivery_fee),
      deliveryFeeEditable: Boolean(part.delivery_fee_editable),
      adjustmentAmount: optionalNumber(part.adjustment_amount),
      merchantAdjustmentAmount: optionalNumber(part.invoice?.merchant_adjustments),
      invoice: normalizeInvoice(part.invoice),
      adjustments: normalizeAdjustments(part.adjustments),
      adjustmentsEditable: Boolean(part.adjustments_editable),
      contractPercent: optionalNumber(part.contract_percent),
      contractAmount: optionalNumber(part.contract_amount),
      storeSubtotal: optionalNumber(part.store_subtotal),
      feeMode: part.fee_mode ?? null,
      merchantFee: optionalNumber(part.merchant_fee),
      deliveredAt: part.delivered_at ?? part.deliveredAt ?? null,
      deliveryRating: mapDeliveryRating(part.delivery_rating),
      cancellationReason: normalizeCancellationReason(part.cancellation_reason),
    })),
    // A single row (`?split=true`) carries its percent on the order itself.
    contractPercent: optionalNumber(r.contract_percent),
    feeMode: r.fee_mode ?? null,
  }
}
