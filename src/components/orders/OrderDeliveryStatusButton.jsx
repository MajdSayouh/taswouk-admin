// Admin button that moves an order through delivery: «جاري التوصيل», then «تم التسليم».
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Popconfirm, Tooltip, message } from 'antd'
import { CarOutlined, CheckCircleOutlined } from '@ant-design/icons'
import { updateOrderStatusForRecord } from '../../services/orderService.js'
import { queryClient } from '../../query/queryClient.js'
import { queryKeys } from '../../query/queryKeys.js'
import { useAuthStore, isAdminRole } from '../../store/authStore.js'
import { nextDeliveryStatus, orderReachedStatus } from '../../utils/orderFulfillment.js'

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
  const [saving, setSaving] = useState(false)

  const orderNum = Number(order.id)
  const isRealOrder = Number.isInteger(orderNum) && orderNum > 0 && !order.isMock
  if (!isRealOrder || !user || !isAdminRole(user.role)) return null

  const status = String(order.status || '').toLowerCase()

  // The backend refuses confirmed → out_for_delivery. Assigning a driver is what moves the
  // order to preparing, so show the button and say what it is waiting for.
  if (status === 'confirmed') {
    return (
      <Tooltip title={t('orders.deliveryStatus.needsDriver')}>
        <span className={block ? 'block w-full' : undefined}>
          <Button size="small" block={block} disabled icon={<CarOutlined />}>
            {t('orders.deliveryStatus.out_for_delivery.action')}
          </Button>
        </span>
      </Tooltip>
    )
  }

  const target = nextDeliveryStatus(status)
  if (!target) return null

  const handleConfirm = async () => {
    setSaving(true)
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
      setSaving(false)
    }
  }

  return (
    <Popconfirm
      // Keyed so a confirmation left open cannot apply to another step or order after a refresh.
      key={`${order.orderType ?? ''}:${order.id}:${target}`}
      title={t(`orders.deliveryStatus.${target}.confirmTitle`, {
        order: String(order.number ?? order.id),
      })}
      description={
        <div className="max-w-xs">{t(`orders.deliveryStatus.${target}.confirmDesc`)}</div>
      }
      okText={t(`orders.deliveryStatus.${target}.action`)}
      cancelText={t('shared.cancel')}
      // Not returned: the popup closes at once and the button itself shows the progress.
      onConfirm={() => {
        void handleConfirm()
      }}
    >
      <Button
        size="small"
        type="primary"
        block={block}
        loading={saving}
        icon={target === 'delivered' ? <CheckCircleOutlined /> : <CarOutlined />}
      >
        {t(`orders.deliveryStatus.${target}.action`)}
      </Button>
    </Popconfirm>
  )
}
