// «تم الشحن» on a local store's order (owner, 2026-12-26): marks it shipped with the shipping
// company's name (required), what the company charged and its waybill (both optional, also later);
// or, once shipped, corrects the name or adds the cost and the waybill. The cost is for the
// record: what the customer pays does not change. The whole cart is shipped together.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Form, Input, InputNumber, Modal, message } from 'antd'
import { recordOrderShipping, setOrderShipped } from '../../services/orderService.js'
import { refreshOrderQueries } from '../../hooks/useOrderDeliveryStatus.js'
import { shippingCostProblem } from '../../utils/orderDeposits.js'
import { COMPANY_MAX, cleanCompany, companyProblem } from '../../utils/localShipment.js'
import { DepositReceiptUpload } from './DepositReceiptUpload.jsx'

/**
 * @param {{
 *   open: boolean
 *   order: { id: string | number, number?: string } | null
 *   shipment: import('../../utils/localShipment.js').LocalShipment | null
 *   onClose: () => void
 *   afterClose: () => void
 * }} props - With no `shipment` it marks the order shipped; with one it edits it. Unmount it in
 *   `afterClose`: it starts from the shipment's own values only when mounted.
 */
export function LocalShippingModal({ open, order, shipment, onClose, afterClose }) {
  const { t } = useTranslation('pages')
  const editing = Boolean(shipment)
  const [company, setCompany] = useState(shipment?.company ?? '')
  const [cost, setCost] = useState(/** @type {number | null} */ (shipment?.shippingCost ?? null))
  const [receipt, setReceipt] = useState(/** @type {File | null} */ (null))
  const [submitting, setSubmitting] = useState(false)
  const [tried, setTried] = useState(false)
  const nameProblem = companyProblem(company)
  const costProblem = shippingCostProblem(cost)
  const orderLabel = String(order?.number ?? order?.id ?? '')

  /** @param {unknown} err */
  const errorText = (err) => {
    const status = err && typeof err === 'object' && 'status' in err ? err.status : null
    if (status === 413) return t('orders.deposits.receiptTooLarge')
    return err && typeof err === 'object' && 'message' in err ? String(err.message) : ''
  }

  const handleSubmit = async () => {
    setTried(true)
    if (submitting || !order || nameProblem || costProblem) return
    const orderId = Number(order.id)
    const newName = shipment && cleanCompany(company) !== shipment.company ? company : null
    const newCost = shipment && cost != null && cost !== shipment.shippingCost ? cost : null
    if (shipment && !newName && newCost == null && !receipt) {
      message.warning(t('orders.localShipping.nothing'))
      return
    }
    setSubmitting(true)
    try {
      if (shipment) {
        await recordOrderShipping(orderId, { company: newName, shippingCost: newCost, receipt })
        message.success(t('orders.localShipping.saved'))
      } else {
        await setOrderShipped(orderId, true, { company, shippingCost: cost })
        if (receipt) {
          try {
            await recordOrderShipping(orderId, { receipt })
          } catch (err) {
            // Shipped all the same: the waybill can be attached again from the order.
            message.warning([t('orders.localShipping.receiptLater'), errorText(err)].filter(Boolean).join(' '))
            onClose()
            return
          }
        }
        message.success(t('orders.localShipping.shipped'))
      }
      onClose()
    } catch (err) {
      const head = editing ? t('orders.localShipping.saveError') : t('orders.deliveryStatus.error')
      message.error([head, errorText(err)].filter(Boolean).join(' '))
    } finally {
      await refreshOrderQueries()
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={
        editing
          ? t('orders.localShipping.editTitle', { company: shipment?.company })
          : t('orders.localShipping.title', { order: orderLabel })
      }
      okText={editing ? t('orders.localShipping.save') : t('orders.deliveryStatus.shipped.action')}
      cancelText={t('shared.cancel')}
      confirmLoading={submitting}
      onOk={() => void handleSubmit()}
      onCancel={() => {
        if (!submitting) onClose()
      }}
      afterClose={afterClose}
      maskClosable={!submitting}
    >
      <div className="space-y-3">
        {editing ? null : <Alert type="info" showIcon title={t('orders.localShipping.hint')} />}
        <Form layout="vertical" requiredMark={false} disabled={submitting}>
          <Form.Item
            label={t('orders.localShipping.company')}
            validateStatus={tried && nameProblem ? 'error' : ''}
            help={
              tried && nameProblem
                ? t(nameProblem === 'tooLong' ? 'orders.localShipping.companyTooLong' : 'orders.localShipping.companyRequired', { max: COMPANY_MAX })
                : undefined
            }
          >
            <Input
              autoFocus
              value={company}
              maxLength={COMPANY_MAX}
              onChange={(e) => setCompany(e.target.value)}
              placeholder={t('orders.localShipping.companyPlaceholder')}
            />
          </Form.Item>
          <Form.Item
            label={t('orders.localShipping.cost')}
            validateStatus={costProblem ? 'error' : ''}
            help={
              costProblem
                ? t(costProblem === 'precision' ? 'orders.deposits.amountPrecision' : 'orders.localShipping.costInvalid')
                : t('orders.localShipping.costHint')
            }
          >
            <InputNumber
              min={0}
              precision={2}
              value={cost}
              onChange={(value) => setCost(value == null ? null : Number(value))}
              placeholder={t('orders.localShipping.cost')}
              suffix="SYP"
              className="!w-60"
            />
          </Form.Item>
          <Form.Item
            label={t('orders.localShipping.receipt')}
            extra={shipment?.receiptUrl ? t('orders.localShipping.receiptReplaces') : t('orders.deposits.receiptHint')}
            className="!mb-0"
          >
            <DepositReceiptUpload
              receipt={receipt}
              label={t('orders.localShipping.receiptPick')}
              disabled={submitting}
              onChange={setReceipt}
            />
          </Form.Item>
        </Form>
      </div>
    </Modal>
  )
}
