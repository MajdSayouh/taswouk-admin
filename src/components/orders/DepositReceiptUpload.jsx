// The receipt of a deposit, or the waybill of the delivery company it came through: one image or
// PDF, kept here and sent with the form, not uploaded on its own.
import { useTranslation } from 'react-i18next'
import { Button, Upload, message } from 'antd'
import { UploadOutlined } from '@ant-design/icons'
import { DEPOSIT_RECEIPT_ACCEPT, receiptProblem } from '../../utils/orderDeposits.js'

/**
 * @param {{
 *   receipt: File | null
 *   label: string
 *   disabled?: boolean
 *   onChange: (receipt: File | null) => void
 * }} props
 */
export function DepositReceiptUpload({ receipt, label, disabled = false, onChange }) {
  const { t } = useTranslation('pages')
  return (
    <Upload
      accept={DEPOSIT_RECEIPT_ACCEPT}
      maxCount={1}
      disabled={disabled}
      fileList={receipt ? [{ uid: 'receipt', name: receipt.name, status: 'done' }] : []}
      beforeUpload={(file) => {
        const problem = receiptProblem(file)
        if (problem) {
          message.error(
            problem === 'size' ? t('orders.deposits.receiptTooLarge') : t('orders.deposits.receiptBadType'),
          )
          return Upload.LIST_IGNORE
        }
        onChange(file)
        return false
      }}
      onRemove={() => onChange(null)}
    >
      <Button icon={<UploadOutlined />}>{label}</Button>
    </Upload>
  )
}
