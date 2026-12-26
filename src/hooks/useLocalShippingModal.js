// Opens LocalShippingModal from a menu or a button: «تم الشحن» with a company on a local order, or
// its shipment's cost and waybill afterwards (owner, 2026-12-26). The modal stays mounted until it
// has finished closing, then starts afresh.
import { useCallback, useState } from 'react'

/**
 * @typedef {{ open: boolean, shipment: import('../utils/localShipment.js').LocalShipment | null }} LocalShippingState
 */

export function useLocalShippingModal() {
  const [state, setState] = useState(/** @type {LocalShippingState | null} */ (null))

  /** With no shipment: mark the order shipped. With one: edit it. */
  const open = useCallback(
    /** @param {import('../utils/localShipment.js').LocalShipment | null} [shipment] */
    (shipment = null) => setState({ open: true, shipment }),
    [],
  )
  const close = useCallback(() => setState((s) => (s ? { ...s, open: false } : s)), [])
  const clear = useCallback(() => setState(null), [])

  return { state, open, close, clear }
}
