/** Fulfillment pipeline (excluding terminal cancelled). Order matches API statuses. */
export const FULFILLMENT_PIPELINE = [
  'pending',
  'confirmed',
  'preparing',
  'out_for_delivery',
  'delivered',
]

/**
 * «تم الشحن» (owner, 2026-12-19): an external order's stage between «جاري التوصيل» and «تم
 * التسليم». Not an API status: the order keeps its own, and the server dates the stage beside it
 * (`shipped_at`), so the stage is what the dashboard shows, filters and counts by.
 */
export const SHIPPED_STAGE = 'shipped'

/** The pipeline an external order goes through: the API's, with «تم الشحن» in its place. */
export const EXTERNAL_PIPELINE = [
  'pending',
  'confirmed',
  'preparing',
  'out_for_delivery',
  SHIPPED_STAGE,
  'delivered',
]

/**
 * A local store's order shipped with a shipping company (owner, 2026-12-26): it leaves the
 * drivers' road, so its timeline reads «قيد الانتظار، مؤكد، تم الشحن، تم التسليم».
 */
export const LOCAL_SHIPPED_PIPELINE = ['pending', 'confirmed', SHIPPED_STAGE, 'delivered']

/**
 * The steps an order's timeline shows.
 * @param {{ isExternal?: boolean, localShipment?: unknown } | null | undefined} order
 */
export function orderPipeline(order) {
  if (order?.isExternal) return EXTERNAL_PIPELINE
  if (order?.localShipment) return LOCAL_SHIPPED_PIPELINE
  return FULFILLMENT_PIPELINE
}

/** The stages the external orders' filter offers, in the owner's order. */
export const EXTERNAL_STAGES = ['confirmed', 'out_for_delivery', SHIPPED_STAGE, 'delivered']

const SHIPPED_FROM = new Set(['confirmed', 'preparing', 'out_for_delivery'])

/**
 * The order's stage: its status, or «تم الشحن» from when an admin marks it until it is delivered
 * or cancelled.
 * @param {{ status?: string, shippedAt?: string | null } | null | undefined} order
 * @returns {string}
 */
export function orderStage(order) {
  const s = String(order?.status ?? '').toLowerCase()
  return order?.shippedAt && SHIPPED_FROM.has(s) ? SHIPPED_STAGE : s
}

/**
 * The `pages` key of a stage's label. External orders say «جاري التوصيل», the owner's word for it.
 * @param {string} stage
 * @param {boolean} [isExternal]
 */
export function stageLabelKey(stage, isExternal = false) {
  return isExternal && stage === 'out_for_delivery'
    ? 'orders.status.out_for_delivery_external'
    : `orders.status.${stage}`
}

/**
 * @param {string} status
 * @returns {number} Active step index in [0, pipeline.length - 1], or -1 if cancelled / unknown terminal
 */
export function getActivePipelineIndex(status) {
  const s = String(status || '').toLowerCase()
  if (s === 'cancelled') return -1
  const i = FULFILLMENT_PIPELINE.indexOf(s)
  return i === -1 ? 0 : i
}

/**
 * @param {string} status
 * @param {string[]} [pipeline]
 * @returns {number} 0–100 for progress bar
 */
export function getFulfillmentProgressPercent(status, pipeline = FULFILLMENT_PIPELINE) {
  const s = String(status || '').toLowerCase()
  if (s === 'cancelled') return 0
  const i = pipeline.indexOf(s)
  if (i === -1) return 0
  const last = pipeline.length - 1
  return Math.round((i / last) * 100)
}

export function isCancelledOrderStatus(status) {
  return String(status || '').toLowerCase() === 'cancelled'
}

/** Max pipeline index (inclusive) where admin may cancel: pending (0), confirmed (1). */
const ADMIN_CANCEL_MAX_PIPELINE_INDEX = 1

/**
 * Whether the dashboard may offer “cancel order” for this status.
 * Matches first two fulfillment steps only; later steps are locked.
 * @param {string} status
 */
export function canAdminCancelOrder(status) {
  const s = String(status || '').toLowerCase()
  const i = FULFILLMENT_PIPELINE.indexOf(s)
  if (i === -1) return false
  return i <= ADMIN_CANCEL_MAX_PIPELINE_INDEX
}

/** The delivery step an admin may take next. Mirrors the backend's allowed transitions. */
const NEXT_DELIVERY_STATUS = {
  preparing: 'out_for_delivery',
  out_for_delivery: 'delivered',
}

/**
 * @param {string} status
 * @returns {'out_for_delivery' | 'delivered' | null} null when there is no delivery step to take
 */
export function nextDeliveryStatus(status) {
  const s = String(status || '').toLowerCase()
  return Object.hasOwn(NEXT_DELIVERY_STATUS, s) ? NEXT_DELIVERY_STATUS[s] : null
}

/**
 * «تم التسليم» straight from the dashboard, without passing through out for delivery: for a
 * confirmed or preparing order (owner, 2026-12-12). Mirrors the backend's
 * ADMIN_DIRECT_DELIVERY_FROM. Out for delivery already has it as its next step.
 */
const DIRECT_DELIVERY_FROM = new Set(['confirmed', 'preparing'])

/**
 * @param {string} status
 * @returns {boolean}
 */
export function canDeliverDirectly(status) {
  return DIRECT_DELIVERY_FROM.has(String(status || '').toLowerCase())
}

/**
 * Whether the order a status change answered with is really in that status. A split cart
 * answers with its least advanced part, so this is false while any live part lags behind.
 * @param {unknown} order
 * @param {string} status
 */
export function orderReachedStatus(order, status) {
  return String(order?.status ?? '').toLowerCase() === status
}

/**
 * Ant Steps item status per step index for the given order status.
 * @param {string} orderStatus
 * @param {number} stepIndex
 * @param {string[]} [pipeline]
 * @returns {'wait' | 'process' | 'finish' | 'error'}
 */
export function fulfillmentStepItemStatus(orderStatus, stepIndex, pipeline = FULFILLMENT_PIPELINE) {
  const s = String(orderStatus || '').toLowerCase()
  if (s === 'cancelled') {
    return stepIndex === 0 ? 'error' : 'wait'
  }
  const activeIdx = pipeline.indexOf(s)
  const lastIdx = pipeline.length - 1
  if (activeIdx === -1) {
    return stepIndex === 0 ? 'process' : 'wait'
  }
  if (activeIdx === lastIdx) {
    return 'finish'
  }
  if (stepIndex < activeIdx) return 'finish'
  if (stepIndex === activeIdx) return 'process'
  return 'wait'
}
