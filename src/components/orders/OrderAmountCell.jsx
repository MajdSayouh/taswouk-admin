// The orders list's amount, in the table and on the phone card. The admin reads the order's value,
// and under it the part of it in cash when the wallet or a deposit paid the rest; the merchant, what they
// are owed (the column says so), or a plain total when the order has no e-invoice.
import { useTranslation } from 'react-i18next'
import { orderListAmounts } from '../../utils/orderListAmounts.js'

/** @param {{ order: Record<string, any>, isAdmin: boolean }} props */
export function OrderAmountCell({ order, isAdmin }) {
  const { t } = useTranslation('pages')
  const { value, cash } = orderListAmounts(order)
  return (
    <span className="tabular-nums text-slate-900">
      {value.toFixed(2)}
      {isAdmin && cash != null ? (
        <span className="block text-xs font-normal text-slate-500">
          {t('orders.cashPart')} {cash.toFixed(2)}
        </span>
      ) : null}
      {!isAdmin && !order.hasInvoice ? (
        <span className="block text-xs font-normal text-slate-500">{t('orders.detail.total')}</span>
      ) : null}
    </span>
  )
}
