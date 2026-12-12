// Admin buttons that move an order through delivery: «جاري التوصيل», then «تم التسليم».
// A confirmed or preparing order may also be marked «تم التسليم» straight away (owner,
// 2026-12-12): one the store or the office handed over itself, or whose driver never pressed it.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Popconfirm, Tooltip, message } from 'antd'
import { CarOutlined, CheckCircleOutlined } from '@ant-design/icons'
import { updateOrderStatusForRecord } from '../../services/orderService.js'
import { queryClient } from '../../query/queryClient.js'
import { queryKeys } from '../../query/queryKeys.js'
import { useAuthStore, isAdminRole } from '../../store/authStore.js'
import {
  canDeliverDirectly,
  nextDeliveryStatus,
  orderReachedStatus,
} from '../../utils/orderFulfillment.js'

// Screens that read an order's delivery status besides the orders list and detail.
const DEPENDENT_QUERY_KEYS = [
  queryKeys.deliveryRuns.root,
  queryKeys.externalInvoices.root,
  queryKeys.drivers.live(),
  ['finance', 'awaitingCost'],
]

/**
 * @param {{
 *   order: { id: string | number; number?: string; status: string; orderType?: string; cartGroup?: string; isSplit?: boolean; isMock?: boolean };
 *   block?: boolean;
 * }} props
 */
export function OrderDeliveryStatusButton({ order, block = false }) {
  const { t } = useTranslation('pages')
  const user = useAuthStore((s) => s.user)
  /** The status being saved, so the other button waits for it. */
  const [savingTarget, setSavingTarget] = useState(/** @type {string | null} */ (null))

  const orderNum = Number(order.id)
  const isRealOrder = Number.isInteger(orderNum) && orderNum > 0 && !order.isMock
  if (!isRealOrder || !user || !isAdminRole(user.role)) return null

  const status = String(order.status || '').toLowerCase()
  const step = nextDeliveryStatus(status)
  const direct = canDeliverDirectly(status)
  // Confirmed is among the direct ones, so it is never dropped here.
  if (!step && !direct) return null

  const moveTo = async (target) => {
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
  }

  /**
   * @param {'out_for_delivery' | 'delivered'} target
   * @param {string} descKey - What the confirmation says will happen.
   */
  const actionButton = (target, descKey) => (
    <Popconfirm
      // Keyed so a confirmation left open cannot apply to another step or order after a refresh.
      key={`${order.orderType ?? ''}:${order.id}:${status}:${target}`}
      title={t(`orders.deliveryStatus.${target}.confirmTitle`, {
        order: String(order.number ?? order.id),
      })}
      description={<div className="max-w-xs">{t(descKey)}</div>}
      okText={t(`orders.deliveryStatus.${target}.action`)}
      cancelText={t('shared.cancel')}
      disabled={savingTarget !== null}
      // Not returned: the popup closes at once and the button itself shows the progress.
      onConfirm={() => {
        void moveTo(target)
      }}
    >
      <Button
        size="small"
        type="primary"
        block={block}
        loading={savingTarget === target}
        disabled={savingTarget !== null && savingTarget !== target}
        icon={target === 'delivered' ? <CheckCircleOutlined /> : <CarOutlined />}
      >
        {t(`orders.deliveryStatus.${target}.action`)}
      </Button>
    </Popconfirm>
  )

  const buttons = []

  // The backend refuses confirmed → out_for_delivery. Assigning a driver is what moves the
  // order to preparing, so show the button and say what it is waiting for.
  if (status === 'confirmed') {
    buttons.push(
      <Tooltip key="needs-driver" title={t('orders.deliveryStatus.needsDriver')}>
        <span className={block ? 'block w-full' : undefined}>
          <Button size="small" block={block} disabled icon={<CarOutlined />}>
            {t('orders.deliveryStatus.out_for_delivery.action')}
          </Button>
        </span>
      </Tooltip>,
    )
  } else if (step) {
    buttons.push(actionButton(step, `orders.deliveryStatus.${step}.confirmDesc`))
  }

  // Out for delivery already offers «تم التسليم» as its next step above.
  if (direct && step !== 'delivered') {
    buttons.push(actionButton('delivered', 'orders.deliveryStatus.deliveredDirectDesc'))
  }

  // In the list's column each button takes a row; in the detail header they sit side by side.
  return block ? <>{buttons}</> : <div className="flex flex-wrap items-center gap-2">{buttons}</div>
}
