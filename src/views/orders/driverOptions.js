// The driver picker of the orders list. Demo drivers (src/mock) are for local development only:
// in production an empty driver list means «لا يوجد سائقون متاحون», never made-up names.
import { getMockDriverById, MOCK_DRIVERS } from '../../mock/driversAndOrdersMock.js'
import { SEND_TO_ALL_STATUSES } from './orderNextAction.js'

/**
 * @typedef {{ id: string, name: string, phone?: string, active: boolean, available?: boolean }} DriverRow
 * @typedef {{ allowMock?: boolean }} DriverOptionsConfig — `allowMock`: import.meta.env.DEV
 */

/** @param {{ name: string, active: boolean, available?: boolean }} d @param {(key: string) => string} t */
function driverOptionLabel(d, t) {
  if (!d.active) return `${d.name} (${t('drivers.inactive')})`
  if (d.available === false) return `${d.name} (${t('orders.driverUnavailable')})`
  return d.name
}

/**
 * The drivers to pick from: the API's, else the demo ones in development only.
 * @param {DriverRow[]} apiDrivers
 * @param {DriverOptionsConfig} [config]
 * @returns {DriverRow[]}
 */
export function pickableDrivers(apiDrivers, { allowMock = false } = {}) {
  if (apiDrivers.length > 0) return apiDrivers
  return allowMock ? MOCK_DRIVERS.map((d) => ({ id: d.id, name: d.name, active: d.active })) : []
}

/**
 * Select options. Drivers the backend won't accept now (inactive or unavailable) are disabled;
 * an already-assigned driver stays listed so the admin can see or clear the assignment.
 * @param {DriverRow[]} apiDrivers
 * @param {Record<string, string>} assignments — this browser's mirror of past assigns
 * @param {(key: string, values?: Record<string, unknown>) => string} t
 * @param {DriverOptionsConfig} [config]
 */
export function buildDriverSelectOptions(apiDrivers, assignments, t, config = {}) {
  const options = pickableDrivers(apiDrivers, config).map((d) => ({
    value: d.id,
    label: driverOptionLabel(d, t),
    disabled: !d.active || d.available === false,
  }))
  const map = new Map(options.map((o) => [String(o.value), o]))
  for (const aid of new Set(Object.values(assignments).filter(Boolean).map(String))) {
    if (map.has(aid)) continue
    const api = apiDrivers.find((d) => String(d.id) === aid)
    const mock = config.allowMock ? getMockDriverById(aid) : null
    let label
    if (api) label = driverOptionLabel(api, t)
    else if (mock) label = driverOptionLabel({ name: mock.name, active: mock.active }, t)
    else label = t('orders.driverOrphan', { id: aid })
    map.set(aid, { value: aid, label, disabled: false })
  }
  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label))
}

/** The driver list's first choice (owner, 2026-12-22): every driver on shift instead of one. */
export const SEND_TO_ALL = 'all'

/**
 * One order's driver options: «إرسال لجميع السائقين» first, then the drivers. Not for a mall order
 * (the backend offers store carts only, and a mall order is assigned by name), nor for one not
 * accepted yet: the backend refuses to offer it, though a named driver may have it.
 * @param {{ orderType?: unknown, status?: unknown }} order
 * @param {{ value: string, label: string, disabled?: boolean }[]} options
 * @param {(key: string) => string} t
 */
export function driverOptionsFor(order, options, t) {
  if (String(order?.orderType ?? 'store').toLowerCase() === 'mall') return options
  if (!SEND_TO_ALL_STATUSES.has(String(order?.status ?? '').toLowerCase())) return options
  return [{ value: SEND_TO_ALL, label: t('orders.sendToAll.option') }, ...options]
}

/**
 * GET /api/delivery/offers/open by order id: every order of an offered cart points at its offer.
 * @param {unknown} rows
 * @returns {Map<string, { sentToAll: boolean, minutesLeft: number, recipients: number }>}
 */
export function openOffersByOrder(rows) {
  const byOrder = new Map()
  for (const row of Array.isArray(rows) ? rows : []) {
    const seconds = Math.max(0, Number(row?.seconds_left) || 0)
    if (seconds === 0) continue
    const offer = {
      sentToAll: Boolean(row?.sent_to_all),
      minutesLeft: Math.ceil(seconds / 60),
      recipients: Number(row?.recipients) || 0,
    }
    for (const id of Array.isArray(row?.order_ids) ? row.order_ids : []) byOrder.set(String(id), offer)
  }
  return byOrder
}

/**
 * Names one driver list of the orders page. Each order has two, the table's and the phone card's, and
 * CSS hides one of them. Both must never be open together: the hidden one takes a press on the other's
 * options for a press outside itself, and closes it before the choice registers.
 * @param {'table' | 'card'} view
 * @param {unknown} orderId
 */
export function driverPickerKey(view, orderId) {
  return `${view}:${String(orderId)}`
}

/**
 * The list that is open after one of them opened or closed. Closing a list leaves another's open.
 * @param {string | null} current
 * @param {string} key
 * @param {boolean} open
 * @returns {string | null}
 */
export function driverPickerAfter(current, key, open) {
  if (open) return key
  return current === key ? null : current
}

/**
 * Name and phone of the assigned driver, for showing it: from the driver list, else from what the
 * order itself carries (`known`), else just the id.
 * @param {string | number | null | undefined} driverId
 * @param {DriverRow[]} apiDrivers
 * @param {DriverOptionsConfig & { known?: { name?: string | null, phone?: string | null } }} [config]
 * @returns {{ name: string, phone: string } | null}
 */
export function resolveAssignedDriver(driverId, apiDrivers, { allowMock = false, known } = {}) {
  if (driverId == null || driverId === '') {
    return known?.name ? { name: known.name, phone: known.phone || '—' } : null
  }
  const id = String(driverId)
  const api = apiDrivers.find((d) => String(d.id) === id)
  if (api) return { name: api.name, phone: api.phone ?? '—' }
  if (known?.name) return { name: known.name, phone: known.phone || '—' }
  const mock = allowMock ? getMockDriverById(driverId) : null
  if (mock) return { name: mock.name, phone: mock.phone }
  return { name: `#${id}`, phone: '—' }
}

/**
 * The driver on an order: the API's, else (admins) this browser's mirror of an assign it made.
 * Sellers cannot assign (POST /api/delivery/assign is admin only), so their mirror is ignored.
 * Shared by the orders list and the dashboard so «بانتظار سائق» counts the same orders.
 * @param {{ id?: unknown, deliveryUserId?: unknown }} order
 * @param {{ isAdmin: boolean, localDriverId?: (orderId: unknown) => unknown }} ctx
 * @returns {string | null}
 */
export function effectiveDriverId(order, { isAdmin, localDriverId }) {
  const api = order?.deliveryUserId
  if (api != null && String(api).trim() !== '') return String(api)
  if (!isAdmin || !localDriverId) return null
  const local = localDriverId(order?.id)
  return local != null && String(local).trim() !== '' ? String(local) : null
}

/**
 * What a seller sees in the driver column (owner, 2026-12-14): the name when the API sends it with
 * the order, the id when only that comes, else «لم يُعيَّن سائق بعد». Sellers cannot assign.
 * @param {{ deliveryUserId?: unknown, deliveryUserName?: string | null }} order
 * @param {(key: string, values?: Record<string, unknown>) => string} t
 * @returns {{ text: string, assigned: boolean }}
 */
export function sellerDriverText(order, t) {
  const name = String(order?.deliveryUserName ?? '').trim()
  if (name) return { text: name, assigned: true }
  const id = order?.deliveryUserId != null ? String(order.deliveryUserId).trim() : ''
  if (id) return { text: t('orders.driverById', { id }), assigned: true }
  return { text: t('orders.driverNotAssignedYet'), assigned: false }
}
