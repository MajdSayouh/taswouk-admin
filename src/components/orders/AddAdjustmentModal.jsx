// «مبلغ إضافي» (owner, 2026-12-13): an admin writes one amount on a store row's e-invoice for what
// was changed with the customer's consent — a substitute at another price, an extra request. It
// moves what the customer pays, and what the merchant is owed when it is theirs.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Form, Input, InputNumber, Modal, Radio, message } from 'antd'
import { addOrderAdjustment } from '../../services/orderService.js'
import { queryClient } from '../../query/queryClient.js'
import { queryKeys } from '../../query/queryKeys.js'
import {
  DESCRIPTION_MAX_LENGTH,
  adjustmentAmountProblem,
  dueWithAdjustment,
  signedAdjustment,
  signedMoney,
} from '../../utils/orderAdjustments.js'

/** @param {number} value */
function money(value) {
  return Number(value).toFixed(2)
}

/**
 * @param {{
 *   open: boolean
 *   orderId: number | null
 *   storeName?: string
 *   total: number
 *   onClose: () => void
 * }} props - `orderId` is the store row; `total` is its `total_amount`, what the customer owes now.
 */
export function AddAdjustmentModal({ open, orderId, storeName = '', total, onClose }) {
  const { t } = useTranslation('pages')
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)
  const direction = Form.useWatch('direction', form) ?? 'increase'
  const typed = Form.useWatch('amount', form)
  const beneficiary = Form.useWatch('beneficiary', form)
  const signed = adjustmentAmountProblem(typed) == null ? signedAdjustment(Number(typed), direction) : null

  const handleSubmit = async () => {
    if (submitting || orderId == null) return
    let values
    try {
      values = await form.validateFields()
    } catch {
      return
    }
    const amount = signedAdjustment(Number(values.amount), values.direction)
    setSubmitting(true)
    try {
      await addOrderAdjustment(Number(orderId), {
        description: values.description,
        amount,
        beneficiary: values.beneficiary,
      })
      message.success(t('orders.adjustments.success', { amount: signedMoney(amount) }))
      onClose()
    } catch (err) {
      const detailText = err && typeof err === 'object' && 'message' in err ? String(err.message) : ''
      message.error(detailText ? `${t('orders.adjustments.error')} ${detailText}` : t('orders.adjustments.error'))
    } finally {
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={
        storeName ? t('orders.adjustments.modalTitleStore', { store: storeName }) : t('orders.adjustments.modalTitle')
      }
      okText={t('orders.adjustments.submit')}
      cancelText={t('shared.cancel')}
      confirmLoading={submitting}
      onOk={() => void handleSubmit()}
      onCancel={() => {
        if (!submitting) onClose()
      }}
      afterClose={() => form.resetFields()}
      maskClosable={!submitting}
      destroyOnHidden
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-600">{t('orders.adjustments.hint')}</p>
        <Form
          form={form}
          layout="vertical"
          requiredMark={false}
          disabled={submitting}
          initialValues={{ direction: 'increase' }}
        >
          <Form.Item
            name="description"
            label={t('orders.adjustments.description')}
            rules={[
              { required: true, whitespace: true, message: t('orders.adjustments.descriptionRequired') },
              { max: DESCRIPTION_MAX_LENGTH, message: t('orders.adjustments.descriptionTooLong', { max: DESCRIPTION_MAX_LENGTH }) },
            ]}
          >
            <Input.TextArea
              autoFocus
              rows={2}
              maxLength={DESCRIPTION_MAX_LENGTH}
              showCount
              placeholder={t('orders.adjustments.descriptionPlaceholder')}
            />
          </Form.Item>
          <Form.Item name="direction" label={t('orders.adjustments.direction')}>
            <Radio.Group optionType="button" buttonStyle="solid">
              <Radio.Button value="increase">{t('orders.adjustments.increase')}</Radio.Button>
              <Radio.Button value="decrease">{t('orders.adjustments.decrease')}</Radio.Button>
            </Radio.Group>
          </Form.Item>
          <Form.Item
            name="amount"
            label={t('orders.adjustments.amount')}
            extra={
              signed != null
                ? t('orders.adjustments.duePreview', { amount: money(dueWithAdjustment(total, signed)) })
                : null
            }
            rules={[
              {
                validator: async (_rule, value) => {
                  const problem = adjustmentAmountProblem(value)
                  if (problem === 'required' || problem === 'zero') {
                    throw new Error(t('orders.adjustments.amountRequired'))
                  }
                  if (problem === 'precision') throw new Error(t('orders.adjustments.precision'))
                },
              },
            ]}
          >
            <InputNumber min={0} precision={2} step={500} suffix="SYP" className="!w-60" />
          </Form.Item>
          <Form.Item
            name="beneficiary"
            label={t('orders.adjustments.beneficiary')}
            extra={beneficiary ? t(`orders.adjustments.beneficiaryHint.${beneficiary}`) : null}
            className="!mb-0"
            rules={[{ required: true, message: t('orders.adjustments.beneficiaryRequired') }]}
          >
            <Radio.Group>
              <Radio value="merchant">{t('orders.adjustments.beneficiaryLabel.merchant')}</Radio>
              <Radio value="taswouk">{t('orders.adjustments.beneficiaryLabel.taswouk')}</Radio>
            </Radio.Group>
          </Form.Item>
        </Form>
      </div>
    </Modal>
  )
}
