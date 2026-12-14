// The driver picker of the orders list. Demo drivers (src/mock) are for local development only:
// in production an empty driver list means «لا يوجد سائقون متاحون», never made-up names.
import { getMockDriverById, MOCK_DRIVERS } from '../../mock/driversAndOrdersMock.js'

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

/**
 * Name and phone of the assigned driver, for showing it.
 * @param {string | number | null | undefined} driverId
 * @param {DriverRow[]} apiDrivers
 * @param {DriverOptionsConfig} [config]
 * @returns {{ name: string, phone: string } | null}
 */
export function resolveAssignedDriver(driverId, apiDrivers, { allowMock = false } = {}) {
  if (driverId == null || driverId === '') return null
  const id = String(driverId)
  const api = apiDrivers.find((d) => String(d.id) === id)
  if (api) return { name: api.name, phone: api.phone ?? '—' }
  const mock = allowMock ? getMockDriverById(driverId) : null
  if (mock) return { name: mock.name, phone: mock.phone }
  return { name: `#${id}`, phone: '—' }
}
