// Admin buttons that move an order through delivery: «جاري التوصيل», then «تم التسليم».
// A confirmed or preparing order may also be marked «تم التسليم» straight away (owner,
// 2026-12-12): one the store or the office handed over itself, or whose driver never pressed it.
// An external order has «تم الشحن» too (owner, 2026-12-19), and once shipped only «تم التسليم».
// So has a local store's order sent with a shipping company (owner, 2026-12-26): its button asks
// for the company.
import { useTranslation } from 'react-i18next'
import { Button, Popconfirm, Tooltip } from 'antd'
import { CarOutlined, CheckCircleOutlined, SendOutlined } from '@ant-design/icons'
import { useAuthStore, isAdminRole } from '../../store/authStore.js'
import { useOrderDeliveryStatus } from '../../hooks/useOrderDeliveryStatus.js'
import { useLocalShippingModal } from '../../hooks/useLocalShippingModal.js'
import { LocalShippingModal } from './LocalShippingModal.jsx'
import {
  SHIPPED_STAGE,
  canDeliverDirectly,
  nextDeliveryStatus,
  orderStage,
} from '../../utils/orderFulfillment.js'

const STEP_ICONS = {
  out_for_delivery: <CarOutlined />,
  shipped: <SendOutlined />,
  delivered: <CheckCircleOutlined />,
}

/**
 * @param {{
 *   order: { id: string | number; number?: string; status: string; orderType?: string; cartGroup?: string; isSplit?: boolean; isMock?: boolean; shippedAt?: string | null; shippedEditable?: boolean; shipsByCompany?: boolean };
 *   block?: boolean;
 * }} props
 */
export function OrderDeliveryStatusButton({ order, block = false }) {
  const { t } = useTranslation('pages')
  const user = useAuthStore((s) => s.user)
  const { savingTarget, moveTo } = useOrderDeliveryStatus(order)
  const shipping = useLocalShippingModal()

  const orderNum = Number(order.id)
  const isRealOrder = Number.isInteger(orderNum) && orderNum > 0 && !order.isMock
  if (!isRealOrder || !user || !isAdminRole(user.role)) return null

  const status = String(order.status || '').toLowerCase()
  const shipped = orderStage(order) === SHIPPED_STAGE
  const step = shipped ? 'delivered' : nextDeliveryStatus(status)
  const direct = canDeliverDirectly(status)
  // Confirmed is among the direct ones, so it is never dropped here.
  if (!step && !direct) return null

  /**
   * @param {'out_for_delivery' | 'shipped' | 'delivered'} target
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
        icon={STEP_ICONS[target]}
      >
        {t(`orders.deliveryStatus.${target}.action`)}
      </Button>
    </Popconfirm>
  )

  const buttons = []

  // The backend refuses confirmed → out_for_delivery. Assigning a driver is what moves the
  // order to preparing, so show the button and say what it is waiting for.
  if (status === 'confirmed' && !shipped) {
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

  // The server says which orders take «تم الشحن», and when.
  if (order.shippedEditable && !shipped && order.shipsByCompany) {
    buttons.push(
      <Button
        key="ship-by-company"
        size="small"
        type="primary"
        block={block}
        disabled={savingTarget !== null}
        icon={STEP_ICONS.shipped}
        onClick={() => shipping.open()}
      >
        {t('orders.deliveryStatus.shipped.action')}
      </Button>,
    )
  } else if (order.shippedEditable && !shipped) {
    buttons.push(actionButton(SHIPPED_STAGE, 'orders.deliveryStatus.shipped.confirmDesc'))
  }
  if (shipping.state) {
    buttons.push(
      <LocalShippingModal
        key="ship-by-company-modal"
        open={shipping.state.open}
        order={order}
        shipment={shipping.state.shipment}
        onClose={shipping.close}
        afterClose={shipping.clear}
      />,
    )
  }

  // Out for delivery already offers «تم التسليم» as its next step above.
  if (direct && step !== 'delivered') {
    buttons.push(actionButton('delivered', 'orders.deliveryStatus.deliveredDirectDesc'))
  }

  // In the list's column each button takes a row; in the detail header they sit side by side.
  return block ? <>{buttons}</> : <div className="flex flex-wrap items-center gap-2">{buttons}</div>
}
