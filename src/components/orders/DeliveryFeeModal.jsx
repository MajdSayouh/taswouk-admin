// «قيمة التوصيل» (owner, 2026-12-12): an admin writes what the customer pays for delivery on one
// store row, before it is delivered. It is added to what the driver collects; the driver sees it
// only inside «اقبض من الزبون», and the merchant never sees it.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Form, InputNumber, Modal, message } from 'antd'
import { setOrderDeliveryFee } from '../../services/orderService.js'
import { queryClient } from '../../query/queryClient.js'
import { queryKeys } from '../../query/queryKeys.js'
import { deliveryFeeProblem, dueWithFee } from '../../utils/orderDeliveryFee.js'

/** @param {number} value */
function money(value) {
  return Number(value).toFixed(2)
}

/**
 * @param {{
 *   open: boolean
 *   orderId: number | null
 *   storeName?: string
 *   currentFee: number
 *   total: number
 *   onClose: () => void
 * }} props - `orderId` is the store row; `total` is its `total_amount`, `currentFee` inside it.
 */
export function DeliveryFeeModal({ open, orderId, storeName = '', currentFee, total, onClose }) {
  const { t } = useTranslation('pages')
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)
  const typed = Form.useWatch('fee', form)
  const preview = deliveryFeeProblem(typed) == null ? dueWithFee(total, currentFee, Number(typed)) : null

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
      await setOrderDeliveryFee(Number(orderId), Number(values.fee))
      message.success(t('orders.deliveryFee.success', { amount: money(values.fee) }))
      onClose()
    } catch (err) {
      const detailText = err && typeof err === 'object' && 'message' in err ? String(err.message) : ''
      message.error(detailText ? `${t('orders.deliveryFee.error')} ${detailText}` : t('orders.deliveryFee.error'))
    } finally {
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={
        storeName ? t('orders.deliveryFee.modalTitleStore', { store: storeName }) : t('orders.deliveryFee.modalTitle')
      }
      okText={t('orders.deliveryFee.submit')}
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
        <p className="text-sm text-slate-600">{t('orders.deliveryFee.hint')}</p>
        <Form
          form={form}
          layout="vertical"
          requiredMark={false}
          disabled={submitting}
          initialValues={{ fee: currentFee }}
        >
          <Form.Item
            name="fee"
            label={t('orders.deliveryFee.amount')}
            extra={
              preview != null
                ? t('orders.deliveryFee.duePreview', { amount: money(preview) })
                : t('orders.deliveryFee.zeroHint')
            }
            className="!mb-0"
            rules={[
              {
                validator: async (_rule, value) => {
                  const problem = deliveryFeeProblem(value)
                  if (problem === 'required') throw new Error(t('orders.deliveryFee.required'))
                  if (problem === 'negative') throw new Error(t('orders.deliveryFee.negative'))
                  if (problem === 'precision') throw new Error(t('orders.deliveryFee.precision'))
                },
              },
            ]}
          >
            <InputNumber min={0} precision={2} step={500} autoFocus suffix="SYP" className="!w-60" />
          </Form.Item>
        </Form>
      </div>
    </Modal>
  )
}
