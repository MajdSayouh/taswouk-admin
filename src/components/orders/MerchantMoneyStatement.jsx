// The payment tab as the merchant reads it: how «المستحق لك» was reached, in the merchant app's own
// words. A fee the customer pays is never mentioned here (the server does not send it either).
import { useTranslation } from 'react-i18next'
import { Alert, Tag } from 'antd'
import { CurrencyNote, MoneyBlock, MoneyLine } from './MoneyLines.jsx'

/** @param {{ statement: NonNullable<ReturnType<typeof import('../../utils/merchantStatement.js').merchantStatement>> }} props */
export function MerchantMoneyStatement({ statement }) {
  const { t } = useTranslation('pages')
  const { cancelled, products, fee, fees, adjustment, due } = statement
  // One percent goes in the label, as in the app; with several stores each names its own.
  const percent = fees.length === 1 ? fees[0].percent : null

  return (
    <div className="flex flex-col gap-3">
      {cancelled !== 'none' ? (
        <Alert
          type="warning"
          showIcon
          message={t(cancelled === 'all' ? 'orders.merchantStatement.cancelledAll' : 'orders.statement.cancelledSome')}
        />
      ) : null}
      <CurrencyNote />
      <MoneyBlock title={t('orders.merchantStatement.title')}>
        <MoneyLine label={t('orders.merchantStatement.products')} amount={products} />
        {fee !== 0 ? (
          <MoneyLine
            label={
              percent != null
                ? t('orders.merchantStatement.feeWithPercent', { percent })
                : t('orders.merchantStatement.fee')
            }
            hint={t('orders.merchantStatement.feeHint')}
            amount={fee}
            signed
          >
            {fees.length > 1
              ? fees.map((row) => (
                  <Tag key={row.key} className="!m-0">
                    <bdi>{row.name || t('shared.emDash')}</bdi>:{' '}
                    {row.percent != null ? `${row.percent}% · ` : ''}
                    {row.amount.toFixed(2)} SYP
                  </Tag>
                ))
              : null}
          </MoneyLine>
        ) : null}
        {adjustment !== 0 ? (
          <MoneyLine
            label={t('orders.merchantStatement.adjustment')}
            hint={t('orders.merchantStatement.adjustmentHint')}
            amount={adjustment}
            signed
          />
        ) : null}
        <MoneyLine
          label={t('orders.merchantStatement.due')}
          hint={t('orders.merchantStatement.dueHint')}
          amount={due}
          kind="total"
          tone="text-emerald-700"
        />
      </MoneyBlock>
    </div>
  )
}
