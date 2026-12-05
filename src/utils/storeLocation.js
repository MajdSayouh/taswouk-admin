// A store's map location, as «المتاجر القريبة» in the customer app needs it.
//
// The backend lists a store under "nearby" only when it has both coordinates
// (stores/nearby.py). (0, 0) is what a client sends for "no fix", and the
// backend stores it as none, so it counts as missing here too. A global store
// is an external shop: it never appears under "nearby", so it is never shown
// as missing a location either.

function finite(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/** Whether the raw API store carries a usable latitude/longitude pair. */
export function hasStoreLocation(raw) {
  const lat = finite(raw?.latitude)
  const lng = finite(raw?.longitude)
  if (lat == null || lng == null) return false
  return !(lat === 0 && lng === 0)
}

/** Whether the list should flag the store: it could be "nearby" but has no location. */
export function needsStoreLocation(row) {
  return Boolean(row) && row.storeType !== 'global' && !row.hasLocation
}

/** The location filter ('all' | 'yes' | 'no') applied to a mapped store row. */
export function matchesLocationFilter(filter, row) {
  if (filter === 'yes') return Boolean(row?.hasLocation)
  if (filter === 'no') return needsStoreLocation(row)
  return true
}
