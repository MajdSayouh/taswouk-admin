// Moves an order to «جاري التوصيل» or «تم التسليم», and marks an external one «تم الشحن» (admins).
// Shared by OrderDeliveryStatusButton (order detail) and the «الإجراء» cell of the orders list, so
// both say and refresh the same.
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { message } from 'antd'
import { setOrderShipped, updateOrderStatusForRecord } from '../services/orderService.js'
import { queryClient } from '../query/queryClient.js'
import { queryKeys } from '../query/queryKeys.js'
import { SHIPPED_STAGE, orderReachedStatus } from '../utils/orderFulfillment.js'

// Screens that read an order's delivery status besides the orders list and detail.
const DEPENDENT_QUERY_KEYS = [
  queryKeys.deliveryRuns.root,
  queryKeys.externalInvoices.root,
  queryKeys.drivers.live(),
  ['finance', 'awaitingCost'],
]

/** Reloads every screen that reads an order's delivery stage, the orders themselves last. */
export async function refreshOrderQueries() {
  for (const queryKey of DEPENDENT_QUERY_KEYS) {
    void queryClient.invalidateQueries({ queryKey })
  }
  await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
}

/**
 * @param {{ id: string | number, status: string, orderType?: string }} order
 * @returns {{
 *   savingTarget: string | null,
 *   moveTo: (target: 'out_for_delivery' | 'shipped' | 'delivered') => Promise<void>,
 *   undoShipped: () => Promise<void>,
 * }}
 */
export function useOrderDeliveryStatus(order) {
  const { t } = useTranslation('pages')
  /** The status being saved, so the other action waits for it. */
  const [savingTarget, setSavingTarget] = useState(/** @type {string | null} */ (null))

  /** Saves one step: `save` answers with the message key, and whether every part moved. */
  const run = useCallback(
    async (target, save) => {
      setSavingTarget(target)
      try {
        const { key, whole = true } = await save()
        if (whole) message.success(t(key))
        else message.warning(t('orders.deliveryStatus.partial'))
      } catch (err) {
        const detail = err && typeof err === 'object' && 'message' in err ? String(err.message) : ''
        message.error(`${t('orders.deliveryStatus.error')} ${detail}`.trim())
      } finally {
        // After a refusal too: it usually means the driver moved the order first.
        await refreshOrderQueries()
        setSavingTarget(null)
      }
    },
    [t],
  )

  const moveTo = useCallback(
    (target) =>
      run(target, async () => {
        const key = `orders.deliveryStatus.${target}.success`
        if (target === SHIPPED_STAGE) {
          await setOrderShipped(Number(order.id), true)
          return { key }
        }
        const updated = await updateOrderStatusForRecord(order, target)
        // A cart moves the parts it can and answers 200 with the rest where they were.
        return { key, whole: orderReachedStatus(updated, target) }
      }),
    [order, run],
  )

  const undoShipped = useCallback(
    () =>
      run(SHIPPED_STAGE, async () => {
        await setOrderShipped(Number(order.id), false)
        return { key: 'orders.deliveryStatus.shipped.undone' }
      }),
    [order, run],
  )

  return { savingTarget, moveTo, undoShipped }
}
