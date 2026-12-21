// The pieces an order's statement is drawn from: a titled block whose lines add up to its last one.
import { useTranslation } from 'react-i18next'
import { Tooltip } from 'antd'
import { InfoCircleOutlined } from '@ant-design/icons'
import { moneyText, oldLiraText } from '../../utils/moneyText.js'

export function MoneyBlock({ title, children }) {
  return (
    <section className="overflow-hidden rounded-lg border border-slate-200">
      <h4 className="!m-0 border-b border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800">
        {title}
      </h4>
      <dl className="!m-0 divide-y divide-slate-100">{children}</dl>
    </section>
  )
}

/**
 * One line of a block. `total` is the block's own result («المطلوب نقداً من الزبون»), with its worth
 * in old pounds under it; `subtotal` a sum on the way to it. `amountNode` replaces the plain amount,
 * and `children` go under the label.
 */
export function MoneyLine({ label, hint, amount, signed, kind, tone = 'text-slate-900', amountNode, children }) {
  const { t } = useTranslation('pages')
  const strong = kind != null
  return (
    <div
      className={`flex items-start justify-between gap-3 px-3 py-2 ${kind === 'total' ? 'bg-slate-50' : ''}`}
    >
      <dt className={`min-w-0 text-sm ${strong ? '!font-semibold text-slate-900' : '!font-normal text-slate-600'}`}>
        <span className="inline-flex items-center gap-1">
          {label}
          {hint ? (
            // On a tablet there is no hover: a tap opens it too.
            <Tooltip title={hint} trigger={['hover', 'focus', 'click']}>
              <button
                type="button"
                aria-label={t('orders.statement.helpAria', { label })}
                className="inline-flex cursor-help items-center border-0 bg-transparent p-1 !text-slate-400 hover:!text-slate-600"
              >
                <InfoCircleOutlined aria-hidden />
              </button>
            </Tooltip>
          ) : null}
        </span>
        {children ? <div className="mt-1 flex flex-wrap items-center gap-1.5 font-normal">{children}</div> : null}
      </dt>
      <dd
        className={`!m-0 shrink-0 whitespace-nowrap text-end ${kind === 'total' ? 'text-base' : 'text-sm'} ${
          strong ? 'font-semibold' : 'font-medium'
        } ${tone}`}
      >
        {amountNode ?? (
          <span className="tabular-nums" dir="ltr">
            {moneyText(amount, signed)}
          </span>
        )}
        {kind === 'total' && amount !== 0 ? (
          <span className="block text-xs font-normal tabular-nums text-slate-500">
            {/* The isolates keep a minus on the number's left inside Arabic text. */}
            {t('orders.statement.oldLira', { amount: `\u2066${oldLiraText(amount)}\u2069` })}
          </span>
        ) : null}
      </dd>
    </div>
  )
}

/** Which pounds the amounts below are in. */
export function CurrencyNote() {
  const { t } = useTranslation('pages')
  return <p className="!m-0 text-xs text-slate-500">{t('orders.statement.currencyNote')}</p>
}
