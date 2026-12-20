// «وصل الشحن» (owner, 2026-12-20, Dana's request): what the delivery company charged and its
// waybill, on a deposit that came through one, written when the waybill arrives, in any stage of
// the order. For the record only: nothing of what the customer owes changes.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Form, InputNumber, Modal, message } from 'antd'
import { recordDepositShipping } from '../../services/orderService.js'
import { queryClient } from '../../query/queryClient.js'
import { queryKeys } from '../../query/queryKeys.js'
import { shippingCostProblem } from '../../utils/orderDeposits.js'
import { DepositReceiptUpload } from './DepositReceiptUpload.jsx'

/**
 * @param {{
 *   open: boolean
 *   orderId: number
 *   deposit: import('../../utils/orderDeposits.js').OrderDeposit | null
 *   onClose: () => void
 *   afterClose: () => void
 * }} props - `orderId` is the store row. Unmount it in `afterClose`: it starts from the
 *   deposit's own cost, and with no file picked, only when mounted.
 */
export function DepositShippingModal({ open, orderId, deposit, onClose, afterClose }) {
  const { t } = useTranslation('pages')
  const [cost, setCost] = useState(/** @type {number | null} */ (deposit?.shippingCost ?? null))
  const [receipt, setReceipt] = useState(/** @type {File | null} */ (null))
  const [submitting, setSubmitting] = useState(false)
  const problem = shippingCostProblem(cost)
  const nothing = (cost == null || cost === deposit?.shippingCost) && !receipt

  const handleSubmit = async () => {
    if (submitting || !deposit || problem) return
    if (nothing) {
      message.warning(t('orders.deposits.shippingEmpty'))
      return
    }
    setSubmitting(true)
    try {
      await recordDepositShipping(orderId, deposit.id, { shippingCost: cost, receipt })
      message.success(t('orders.deposits.shippingSuccess'))
      onClose()
    } catch (err) {
      const status = err && typeof err === 'object' && 'status' in err ? err.status : null
      const detailText =
        status === 413
          ? t('orders.deposits.receiptTooLarge')
          : err && typeof err === 'object' && 'message' in err
            ? String(err.message)
            : ''
      message.error([t('orders.deposits.shippingError'), detailText].filter(Boolean).join(' '))
    } finally {
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={
        deposit?.carrierName
          ? t('orders.deposits.shippingTitleCompany', { company: deposit.carrierName })
          : t('orders.deposits.shippingTitle')
      }
      okText={t('orders.deposits.shippingSubmit')}
      cancelText={t('shared.cancel')}
      okButtonProps={{ disabled: Boolean(problem) }}
      confirmLoading={submitting}
      onOk={() => void handleSubmit()}
      onCancel={() => {
        if (!submitting) onClose()
      }}
      afterClose={afterClose}
      maskClosable={!submitting}
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-600">{t('orders.deposits.shippingHint')}</p>
        <Form layout="vertical" requiredMark={false} disabled={submitting}>
          <Form.Item
            label={t('orders.deposits.shippingCost')}
            validateStatus={problem ? 'error' : ''}
            help={problem ? t(problem === 'precision' ? 'orders.deposits.amountPrecision' : 'orders.deposits.shippingCostInvalid') : undefined}
          >
            <InputNumber
              min={0}
              precision={2}
              autoFocus
              value={cost}
              onChange={(value) => setCost(value == null ? null : Number(value))}
              placeholder={t('orders.deposits.shippingCost')}
              suffix="SYP"
              className="!w-60"
            />
          </Form.Item>
          <Form.Item
            label={t('orders.deposits.waybill')}
            extra={deposit?.receiptUrl ? t('orders.deposits.shippingReplaces') : t('orders.deposits.receiptHint')}
            className="!mb-0"
          >
            <DepositReceiptUpload
              receipt={receipt}
              label={t('orders.deposits.waybillPick')}
              disabled={submitting}
              onChange={setReceipt}
            />
          </Form.Item>
        </Form>
      </div>
    </Modal>
  )
}
