// «الشحن» in an order's details (owner, 2026-12-26): the shipping company a local order went with,
// what it charged and its waybill, and a button to add or correct them, in any stage.
import { useTranslation } from 'react-i18next'
import { Button, Tag } from 'antd'
import { EditOutlined, PaperClipOutlined } from '@ant-design/icons'
import { useLocalShippingModal } from '../../hooks/useLocalShippingModal.js'
import { LocalShippingModal } from './LocalShippingModal.jsx'

/**
 * The button names what is missing, or offers to correct it all once nothing is.
 * @param {import('../../utils/localShipment.js').LocalShipment} shipment
 */
function editLabelKey(shipment) {
  const hasCost = shipment.shippingCost != null
  const hasReceipt = Boolean(shipment.receiptUrl)
  if (hasCost && hasReceipt) return 'orders.localShipping.edit'
  if (hasCost) return 'orders.localShipping.addReceipt'
  if (hasReceipt) return 'orders.localShipping.addCost'
  return 'orders.localShipping.addCostAndReceipt'
}

/** @param {number} value */
function syp(value) {
  return `${Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })} SYP`
}

/**
 * @param {{
 *   order: { id: string | number, number?: string, localShipment: import('../../utils/localShipment.js').LocalShipment }
 * }} props
 */
export function LocalShipmentSummary({ order }) {
  const { t } = useTranslation('pages')
  const shipping = useLocalShippingModal()
  const shipment = order.localShipment

  return (
    <div className="flex flex-col items-start gap-1.5">
      <span className="font-medium">{shipment.company}</span>
      <span className="text-sm">
        {t('orders.localShipping.cost')}:{' '}
        {shipment.shippingCost != null ? (
          syp(shipment.shippingCost)
        ) : (
          <Tag color="orange" className="!m-0">{t('orders.localShipping.costNotYet')}</Tag>
        )}
      </span>
      <span className="text-sm">
        {shipment.receiptUrl ? (
          <a href={shipment.receiptUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1">
            <PaperClipOutlined />
            {t('orders.localShipping.receipt')}
          </a>
        ) : (
          <>
            {t('orders.localShipping.receipt')}:{' '}
            <Tag color="orange" className="!m-0">{t('orders.localShipping.receiptNotYet')}</Tag>
          </>
        )}
      </span>
      <Button size="small" icon={<EditOutlined />} onClick={() => shipping.open(shipment)}>
        {t(editLabelKey(shipment))}
      </Button>
      {shipping.state ? (
        <LocalShippingModal
          open={shipping.state.open}
          order={order}
          shipment={shipping.state.shipment}
          onClose={shipping.close}
          afterClose={shipping.clear}
        />
      ) : null}
    </div>
  )
}
