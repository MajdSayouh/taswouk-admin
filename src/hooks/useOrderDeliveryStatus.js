// Moves an order to «جاري التوصيل» or «تم التسليم» (admins). Shared by OrderDeliveryStatusButton
// (order detail) and the «الإجراء» cell of the orders list, so both say and refresh the same.
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { message } from 'antd'
import { updateOrderStatusForRecord } from '../services/orderService.js'
import { queryClient } from '../query/queryClient.js'
import { queryKeys } from '../query/queryKeys.js'
import { orderReachedStatus } from '../utils/orderFulfillment.js'

// Screens that read an order's delivery status besides the orders list and detail.
const DEPENDENT_QUERY_KEYS = [
  queryKeys.deliveryRuns.root,
  queryKeys.externalInvoices.root,
  queryKeys.drivers.live(),
  ['finance', 'awaitingCost'],
]

/**
 * @param {{ id: string | number, status: string, orderType?: string }} order
 * @returns {{ savingTarget: string | null, moveTo: (target: 'out_for_delivery' | 'delivered') => Promise<void> }}
 */
export function useOrderDeliveryStatus(order) {
  const { t } = useTranslation('pages')
  /** The status being saved, so the other action waits for it. */
  const [savingTarget, setSavingTarget] = useState(/** @type {string | null} */ (null))

  const moveTo = useCallback(
    async (target) => {
      setSavingTarget(target)
      try {
        const updated = await updateOrderStatusForRecord(order, target)
        // A cart moves the parts it can and answers 200 with the rest where they were.
        if (orderReachedStatus(updated, target)) {
          message.success(t(`orders.deliveryStatus.${target}.success`))
        } else {
          message.warning(t('orders.deliveryStatus.partial'))
        }
      } catch (err) {
        const detail = err && typeof err === 'object' && 'message' in err ? String(err.message) : ''
        message.error(`${t('orders.deliveryStatus.error')} ${detail}`.trim())
      } finally {
        // After a refusal too: it usually means the driver moved the order first.
        for (const queryKey of DEPENDENT_QUERY_KEYS) {
          void queryClient.invalidateQueries({ queryKey })
        }
        await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
        setSavingTarget(null)
      }
    },
    [order, t],
  )

  return { savingTarget, moveTo }
}
