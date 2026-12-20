// «تسجيل عربون» (owner, 2026-12-09): an admin records an amount the customer paid ahead on one
// store row while it is confirmed or preparing. It comes off what the driver collects, and the
// server notifies the customer of the amount and what is left to pay on delivery. By hand of a
// delivery person it takes their name; through a delivery company, the company's, what it charged
// and its waybill, these two now or later from the deposits list (owner, 2026-12-20).
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Form, Input, InputNumber, Modal, Select, message } from 'antd'
import { recordOrderDeposit } from '../../services/orderService.js'
import { queryClient } from '../../query/queryClient.js'
import { queryKeys } from '../../query/queryKeys.js'
import {
  DELIVERY_COMPANY,
  DEPOSIT_CARRIER_MAX,
  DEPOSIT_METHODS,
  DEPOSIT_NOTE_MAX,
  cleanCarrierName,
  depositAmountProblem,
  depositMax,
  shippingCostProblem,
} from '../../utils/orderDeposits.js'
import { DepositReceiptUpload } from './DepositReceiptUpload.jsx'

/** @param {number} value */
function money(value) {
  return Number(value).toFixed(2)
}

/**
 * @param {{
 *   open: boolean
 *   orderId: number | null
 *   storeName?: string
 *   maxAmount: number
 *   onClose: () => void
 * }} props - `orderId` is the store row (`items[].order_id`); `maxAmount` is what is still due
 *   on it (its `total_amount`).
 */
export function RecordDepositModal({ open, orderId, storeName = '', maxAmount, onClose }) {
  const { t } = useTranslation('pages')
  const [form] = Form.useForm()
  const method = Form.useWatch('method', form)
  const byCompany = method === DELIVERY_COMPANY
  const [receipt, setReceipt] = useState(/** @type {File | null} */ (null))
  const [submitting, setSubmitting] = useState(false)
  const max = depositMax(maxAmount)

  const handleSubmit = async () => {
    if (submitting || orderId == null) return
    let values
    try {
      values = await form.validateFields()
    } catch {
      return
    }
    setSubmitting(true)
    try {
      await recordOrderDeposit(Number(orderId), {
        amount: Number(values.amount),
        method: values.method,
        carrierName: values.method === DELIVERY_COMPANY ? values.companyName : values.courierName,
        shippingCost: values.shippingCost,
        note: values.note ?? '',
        receipt,
      })
      message.success(t('orders.deposits.success', { amount: money(values.amount) }))
      onClose()
    } catch (err) {
      // nginx turns away a body over its limit before the API sees it, with an HTML page.
      const status = err && typeof err === 'object' && 'status' in err ? err.status : null
      const detailText =
        status === 413
          ? t('orders.deposits.receiptTooLarge')
          : err && typeof err === 'object' && 'message' in err
            ? String(err.message)
            : ''
      message.error(detailText ? `${t('orders.deposits.error')} ${detailText}` : t('orders.deposits.error'))
    } finally {
      // As «إضافة صنف» does: the cart and its deposits are read again either way.
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
      setSubmitting(false)
    }
  }

  const resetState = () => {
    form.resetFields()
    setReceipt(null)
  }

  return (
    <Modal
      open={open}
      title={storeName ? t('orders.deposits.modalTitleStore', { store: storeName }) : t('orders.deposits.modalTitle')}
      okText={t('orders.deposits.submit')}
      cancelText={t('shared.cancel')}
      okButtonProps={{ disabled: max <= 0 }}
      confirmLoading={submitting}
      onOk={() => void handleSubmit()}
      onCancel={() => {
        if (!submitting) onClose()
      }}
      afterClose={resetState}
      maskClosable={!submitting}
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-600">{t('orders.deposits.hint')}</p>
        <Form form={form} layout="vertical" requiredMark={false} disabled={submitting}>
          {/* The input has no `max`: InputNumber would quietly lower a larger amount on blur,
              and the admin should see that it is more than is due instead. */}
          <Form.Item
            name="amount"
            label={t('orders.deposits.amount')}
            extra={max > 0 ? t('orders.deposits.amountMax', { max: money(max) }) : t('orders.deposits.nothingDue')}
            rules={[
              {
                validator: async (_rule, value) => {
                  const problem = depositAmountProblem(value, max)
                  if (problem === 'required') throw new Error(t('orders.deposits.amountRequired'))
                  if (problem === 'precision') throw new Error(t('orders.deposits.amountPrecision'))
                  if (problem === 'max') throw new Error(t('orders.deposits.amountTooHigh', { max: money(max) }))
                },
              },
            ]}
          >
            <InputNumber
              min={0}
              precision={2}
              autoFocus
              disabled={max <= 0 || submitting}
              placeholder={t('orders.deposits.amountPlaceholder')}
              suffix="SYP"
              className="!w-60"
            />
          </Form.Item>
          <Form.Item
            name="method"
            label={t('orders.deposits.method')}
            rules={[{ required: true, message: t('orders.deposits.methodRequired') }]}
          >
            <Select
              placeholder={t('orders.deposits.methodPlaceholder')}
              className="!w-60"
              options={DEPOSIT_METHODS.map((method) => ({
                value: method,
                label: t(`orders.deposits.methods.${method}`),
              }))}
            />
          </Form.Item>
          {method === 'courier' ? (
            <Form.Item name="courierName" label={t('orders.deposits.courierName')}>
              <Input
                dir="auto"
                maxLength={DEPOSIT_CARRIER_MAX}
                autoComplete="off"
                placeholder={t('orders.deposits.courierNamePlaceholder')}
                className="!w-60"
              />
            </Form.Item>
          ) : null}
          {byCompany ? (
            <>
              <Form.Item
                name="companyName"
                label={t('orders.deposits.companyName')}
                rules={[
                  {
                    validator: async (_rule, value) => {
                      if (!cleanCarrierName(value)) throw new Error(t('orders.deposits.companyNameRequired'))
                    },
                  },
                ]}
              >
                <Input
                  dir="auto"
                  maxLength={DEPOSIT_CARRIER_MAX}
                  autoComplete="off"
                  placeholder={t('orders.deposits.companyNamePlaceholder')}
                  className="!w-60"
                />
              </Form.Item>
              <Form.Item
                name="shippingCost"
                label={t('orders.deposits.shippingCost')}
                extra={t('orders.deposits.shippingLater')}
                rules={[
                  {
                    validator: async (_rule, value) => {
                      const problem = shippingCostProblem(value)
                      if (problem === 'invalid') throw new Error(t('orders.deposits.shippingCostInvalid'))
                      if (problem === 'precision') throw new Error(t('orders.deposits.amountPrecision'))
                    },
                  },
                ]}
              >
                <InputNumber
                  min={0}
                  precision={2}
                  placeholder={t('orders.deposits.shippingCostPlaceholder')}
                  suffix="SYP"
                  className="!w-60"
                />
              </Form.Item>
            </>
          ) : null}
          <Form.Item
            label={byCompany ? t('orders.deposits.waybill') : t('orders.deposits.receipt')}
            extra={t('orders.deposits.receiptHint')}
          >
            <DepositReceiptUpload
              receipt={receipt}
              label={byCompany ? t('orders.deposits.waybillPick') : t('orders.deposits.receiptPick')}
              disabled={submitting}
              onChange={setReceipt}
            />
          </Form.Item>
          <Form.Item name="note" label={t('orders.deposits.note')} className="!mb-0">
            <Input.TextArea
              rows={2}
              dir="auto"
              maxLength={DEPOSIT_NOTE_MAX}
              showCount
              placeholder={t('orders.deposits.notePlaceholder')}
            />
          </Form.Item>
        </Form>
      </div>
    </Modal>
  )
}
