// «الإجراء» cell of the orders list: the order's next step as one main button, the rest in «⋯».
// The steps and their confirmations are the ones the row had before (see orderNextAction.js).
import { useTranslation } from 'react-i18next'
import { App, Button, Dropdown, Popconfirm } from 'antd'
import {
  CarOutlined,
  CheckCircleOutlined,
  CheckOutlined,
  CloseCircleOutlined,
  EyeOutlined,
  MoreOutlined,
  UserAddOutlined,
} from '@ant-design/icons'
import { useOrderDeliveryStatus } from '../../hooks/useOrderDeliveryStatus.js'
import { getOrderActions } from './orderNextAction.js'

/**
 * @param {{
 *   order: Record<string, any>,
 *   isAdmin: boolean,
 *   accepting?: boolean,
 *   cancelling?: boolean,
 *   block?: boolean,
 *   onAccept: (order: Record<string, any>) => void,
 *   onAssignDriver: (order: Record<string, any>) => void,
 *   onCancel: (order: Record<string, any>) => void,
 *   onOpenDetail: (order: Record<string, any>) => void,
 * }} props
 */
export function OrderActionCell({
  order,
  isAdmin,
  accepting = false,
  cancelling = false,
  block = false,
  onAccept,
  onAssignDriver,
  onCancel,
  onOpenDetail,
}) {
  const { t } = useTranslation('pages')
  const { modal } = App.useApp()
  const { savingTarget, moveTo } = useOrderDeliveryStatus(order)
  const { primary, menu } = getOrderActions(order, { isAdmin })
  const orderLabel = String(order.number ?? order.id)
  const busy = savingTarget !== null || accepting || cancelling
  const size = block ? 'middle' : 'small'

  /** @param {'out_for_delivery' | 'delivered'} target */
  const deliveryButton = (target) => (
    <Popconfirm
      // Keyed so a confirmation left open cannot apply to another step or order after a refresh.
      key={`${order.orderType ?? ''}:${order.id}:${order.status}:${target}`}
      title={t(`orders.deliveryStatus.${target}.confirmTitle`, { order: orderLabel })}
      description={<div className="max-w-xs">{t(`orders.deliveryStatus.${target}.confirmDesc`)}</div>}
      okText={t(`orders.deliveryStatus.${target}.action`)}
      cancelText={t('shared.cancel')}
      disabled={busy}
      onConfirm={() => {
        void moveTo(target)
      }}
    >
      <Button
        type="primary"
        size={size}
        block={block}
        loading={savingTarget === target}
        disabled={busy && savingTarget !== target}
        icon={target === 'delivered' ? <CheckCircleOutlined /> : <CarOutlined />}
      >
        {t(`orders.deliveryStatus.${target}.action`)}
      </Button>
    </Popconfirm>
  )

  let main
  if (primary === 'accept') {
    main = (
      <Button
        type="primary"
        size={size}
        block={block}
        icon={<CheckOutlined />}
        loading={accepting}
        disabled={busy && !accepting}
        onClick={() => onAccept(order)}
      >
        {t('orders.acceptOrder')}
      </Button>
    )
  } else if (primary === 'assignDriver') {
    main = (
      <Button
        type="primary"
        size={size}
        block={block}
        icon={<UserAddOutlined />}
        disabled={busy}
        onClick={() => onAssignDriver(order)}
      >
        {t('orders.assignDriver')}
      </Button>
    )
  } else if (primary === 'out_for_delivery' || primary === 'delivered') {
    main = deliveryButton(primary)
  } else {
    main = (
      <Button size={size} block={block} icon={<EyeOutlined />} onClick={() => onOpenDetail(order)}>
        {t('shared.details')}
      </Button>
    )
  }

  const items = menu.map((key) => {
    if (key === 'details') {
      return { key, icon: <EyeOutlined />, label: t('shared.details') }
    }
    if (key === 'deliverDirect') {
      return { key, icon: <CheckCircleOutlined />, label: t('orders.actions.deliverDirect'), disabled: busy }
    }
    return { key, icon: <CloseCircleOutlined />, label: t('orders.cancelOrder'), danger: true, disabled: busy }
  })

  const onMenuClick = ({ key }) => {
    if (key === 'details') onOpenDetail(order)
    else if (key === 'cancel') onCancel(order)
    else if (key === 'deliverDirect') {
      modal.confirm({
        title: t('orders.deliveryStatus.delivered.confirmTitle', { order: orderLabel }),
        content: t('orders.deliveryStatus.deliveredDirectDesc'),
        okText: t('orders.deliveryStatus.delivered.action'),
        cancelText: t('shared.cancel'),
        onOk: () => moveTo('delivered'),
      })
    }
  }

  return (
    // The row opens the order on click; the buttons, and their menus and confirmations rendered
    // elsewhere in the page (React still bubbles their clicks through here), must not.
    <div
      className={block ? 'flex items-stretch gap-2' : 'flex items-center gap-1.5'}
      onClick={(e) => e.stopPropagation()}
      role="presentation"
    >
      <div className={block ? 'min-w-0 flex-1' : undefined}>{main}</div>
      {items.length ? (
        <Dropdown trigger={['click']} menu={{ items, onClick: onMenuClick }} placement="bottomRight">
          <Button
            size={size}
            icon={<MoreOutlined />}
            aria-label={t('orders.actions.more', { order: orderLabel })}
            loading={cancelling || (savingTarget === 'delivered' && primary !== 'delivered')}
          />
        </Dropdown>
      ) : null}
    </div>
  )
}
