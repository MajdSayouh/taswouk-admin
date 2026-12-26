// «تم الشحن» on a local store's order (owner, 2026-12-26): sent to the customer with a shipping
// company that is not part of Taswouk. The company's name is required when it is marked; what it
// charged and its waybill come then or later. The cost is for the record: what the customer pays
// does not change. One shipment for a whole cart.

/**
 * @typedef {{ company: string, shippingCost: number | null, receiptUrl: string | null }} LocalShipment
 */

/** The longest company name the server keeps. */
export const COMPANY_MAX = 150

/**
 * The server's `local_shipment`, or null when the order was not shipped with a company.
 * @param {unknown} raw
 * @returns {LocalShipment | null}
 */
export function mapLocalShipment(raw) {
  if (!raw || typeof raw !== 'object') return null
  const r = /** @type {Record<string, unknown>} */ (raw)
  const company = String(r.company ?? '').trim()
  if (!company) return null
  const cost = r.shipping_cost == null || r.shipping_cost === '' ? null : Number(r.shipping_cost)
  return {
    company,
    shippingCost: cost != null && Number.isFinite(cost) ? cost : null,
    receiptUrl: typeof r.receipt_url === 'string' && r.receipt_url ? r.receipt_url : null,
  }
}

/** The name as the server keeps it: spaces folded. @param {unknown} value */
export function cleanCompany(value) {
  return String(value ?? '').split(/\s+/).filter(Boolean).join(' ')
}

/**
 * Why the company name cannot be sent, or null.
 * @param {unknown} value
 * @returns {'required' | 'tooLong' | null}
 */
export function companyProblem(value) {
  const company = cleanCompany(value)
  if (!company) return 'required'
  if (company.length > COMPANY_MAX) return 'tooLong'
  return null
}

/** SYP with two decimals, as the server reads it. @param {number} value */
function costText(value) {
  return (Math.round(Number(value) * 100) / 100).toFixed(2)
}

/**
 * The body of `PATCH /api/orders/{id}/shipped` that marks a local order shipped.
 * @param {{ company: string, shippingCost?: number | null }} values
 */
export function shippedBody({ company, shippingCost }) {
  /** @type {{ shipped: true, company: string, shipping_cost?: string }} */
  const body = { shipped: true, company: cleanCompany(company) }
  if (shippingCost != null && Number.isFinite(Number(shippingCost))) {
    body.shipping_cost = costText(shippingCost)
  }
  return body
}

/**
 * The fields of `POST /api/orders/{id}/shipping`: only what is sent changes.
 * @param {{ company?: string | null, shippingCost?: number | null, receipt?: Blob | null }} values
 * @returns {[string, string | Blob][]}
 */
export function shippingDetailsFields({ company, shippingCost, receipt }) {
  /** @type {[string, string | Blob][]} */
  const fields = []
  const name = cleanCompany(company)
  if (name) fields.push(['company', name])
  if (shippingCost != null && Number.isFinite(Number(shippingCost))) {
    fields.push(['shipping_cost', costText(shippingCost)])
  }
  if (receipt) fields.push(['receipt', receipt])
  return fields
}
