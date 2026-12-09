// «سبب الإلغاء»: asked whenever an admin cancels an order or part of one. The backend refuses an
// admin's cancel without a reason, so this dialog is also the confirmation. «العربون» reuses it
// for voiding a deposit, with its own label and hint.
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Input, Modal } from 'antd'
import {
  CANCEL_REASON_MAX_LENGTH,
  cleanCancelReason,
  isCancelReasonValid,
} from '../../utils/adminCancelReason.js'

/**
 * @param {{
 *   open: boolean
 *   title: string
 *   description?: string
 *   okText: string
 *   cancelText?: string
 *   label?: string
 *   placeholder?: string
 *   hint?: string
 *   onSubmit: (reason: string) => Promise<unknown>
 *   onClose: () => void
 * }} props - `onSubmit` gets the trimmed reason. The dialog closes when it is done, and stays
 *   open with the text kept when it throws or answers `false` (the caller shows the error).
 *   `label`, `placeholder`, `hint` and `cancelText` default to the order cancel's wording.
 */
export function CancelReasonModal({
  open,
  title,
  description,
  okText,
  cancelText,
  label,
  placeholder,
  hint,
  onSubmit,
  onClose,
}) {
  const { t } = useTranslation('pages')
  const inputId = useId()
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const valid = isCancelReasonValid(reason)

  const handleOk = async () => {
    if (!valid || submitting) return
    setSubmitting(true)
    try {
      const done = await onSubmit(cleanCancelReason(reason))
      if (done !== false) onClose()
    } catch {
      // Shown by the caller; keep the dialog so the reason is not lost.
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={title}
      okText={okText}
      cancelText={cancelText ?? t('shared.cancel')}
      okButtonProps={{ danger: true, disabled: !valid }}
      confirmLoading={submitting}
      onOk={() => void handleOk()}
      onCancel={() => {
        if (!submitting) onClose()
      }}
      afterClose={() => setReason('')}
      maskClosable={!submitting}
    >
      <div className="space-y-2">
        {description ? <p className="text-sm text-slate-600">{description}</p> : null}
        <label className="block text-sm font-medium text-slate-800" htmlFor={inputId}>
          {label ?? t('orders.cancelReason.label')}
        </label>
        <Input.TextArea
          id={inputId}
          rows={3}
          autoFocus
          dir="auto"
          value={reason}
          maxLength={CANCEL_REASON_MAX_LENGTH}
          showCount
          placeholder={placeholder ?? t('orders.cancelReason.placeholder')}
          status={reason && !valid ? 'error' : undefined}
          onChange={(e) => setReason(e.target.value)}
        />
        <p className="text-xs text-slate-500">{hint ?? t('orders.cancelReason.required')}</p>
      </div>
    </Modal>
  )
}
