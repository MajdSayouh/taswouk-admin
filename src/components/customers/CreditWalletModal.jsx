// «إضافة رصيد» (owner, 2026-12-23): an admin adds an amount to a customer's Taswouk wallet, with the
// reason — POST /api/customers/{id}/wallet/credit. A try whose answer was lost is sent again under
// the same request id, so the server adds it once.
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Form, Input, InputNumber, Modal, message } from 'antd'
import { queryClient } from '../../query/queryClient.js'
import { queryKeys } from '../../query/queryKeys.js'
import { creditCustomerWallet } from '../../services/customerService.js'
import { CREDIT_NOTE_MAX, creditFailure, newCreditRequestId } from '../../utils/customerWallet.js'
import { formatSyp } from '../../utils/externalOrder.js'
import { oldLiraText } from '../../utils/moneyText.js'
import { adjustmentAmountProblem } from '../../utils/orderAdjustments.js'

/**
 * @param {{
 *   open: boolean
 *   customerId: string | number
 *   name: string
 *   balance: number
 *   onClose: () => void
 * }} props - `balance` is what the wallet holds now.
 */
export function CreditWalletModal({ open, customerId, name, balance, onClose }) {
  const { t } = useTranslation('pages')
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)
  const [failure, setFailure] = useState(/** @type {{ kind: string, detail: string } | null} */ (null))
  // Kept until the server answers for it, also when the dialog is closed and opened again.
  const requestId = useRef(/** @type {string | null} */ (null))
  const typed = Form.useWatch('amount', form)
  // Nothing to preview after a lost answer: the amount may be in `balance` already.
  const amount =
    adjustmentAmountProblem(typed) == null && failure?.kind !== 'unknown' ? Number(typed) : null

  const handleSubmit = async () => {
    if (submitting) return
    let values
    try {
      values = await form.validateFields()
    } catch {
      return
    }
    setSubmitting(true)
    setFailure(null)
    requestId.current ??= newCreditRequestId()
    try {
      const result = await creditCustomerWallet(customerId, {
        amount: Number(values.amount),
        note: values.note.trim(),
        requestId: requestId.current,
      })
      requestId.current = null
      message.success(
        t('customer.wallet.credit.success', {
          amount: formatSyp(values.amount),
          balance: formatSyp(result.balance),
        }),
      )
      onClose()
    } catch (err) {
      const kind = creditFailure(err)
      if (kind === 'recorded') requestId.current = null
      setFailure({ kind, detail: kind === 'refused' ? String(err?.message ?? '') : '' })
    } finally {
      // Also after a failure: the amount may be in the wallet.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.orders.customerWallet(customerId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.orders.customer(customerId) }),
      ])
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={t('customer.wallet.credit.modalTitle', { name })}
      okText={t('customer.wallet.credit.submit')}
      cancelText={t('shared.cancel')}
      confirmLoading={submitting}
      onOk={() => void handleSubmit()}
      onCancel={() => {
        if (!submitting) onClose()
      }}
      afterClose={() => {
        form.resetFields()
        setFailure(null)
      }}
      maskClosable={!submitting}
      destroyOnHidden
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-600">{t('customer.wallet.credit.hint')}</p>
        {failure ? (
          <Alert
            type={failure.kind === 'refused' || failure.kind === 'unavailable' ? 'error' : 'warning'}
            showIcon
            title={t(`customer.wallet.credit.${failure.kind}`)}
            description={failure.detail || undefined}
          />
        ) : null}
        <Form form={form} layout="vertical" requiredMark={false} disabled={submitting}>
          <Form.Item
            name="amount"
            label={t('customer.wallet.credit.amount')}
            extra={
              amount != null
                ? t('customer.wallet.credit.preview', {
                    old: oldLiraText(amount),
                    balance: formatSyp(balance + amount),
                  })
                : null
            }
            rules={[
              {
                validator: async (_rule, value) => {
                  const problem = adjustmentAmountProblem(value)
                  if (problem === 'precision') throw new Error(t('customer.wallet.credit.amountPrecision'))
                  if (problem) throw new Error(t('customer.wallet.credit.amountRequired'))
                },
              },
            ]}
          >
            <InputNumber min={0} precision={2} step={50} autoFocus suffix="SYP" className="!w-60" />
          </Form.Item>
          <Form.Item
            name="note"
            label={t('customer.wallet.credit.note')}
            rules={[{ required: true, whitespace: true, message: t('customer.wallet.credit.noteRequired') }]}
          >
            <Input.TextArea
              rows={2}
              dir="auto"
              maxLength={CREDIT_NOTE_MAX}
              showCount
              placeholder={t('customer.wallet.credit.notePlaceholder')}
            />
          </Form.Item>
        </Form>
      </div>
    </Modal>
  )
}
