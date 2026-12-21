// The order's money as the admin reads it, in three blocks that each add up on their own: what the
// customer pays, what the merchant is owed, and the cash left for Taswouk. Every line carries its
// sign, a line that has no amount is left out, and the longer explanations sit behind the (i).
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Alert, Button, Tag, Tooltip } from 'antd'
import { EditOutlined, InfoCircleOutlined, WalletOutlined } from '@ant-design/icons'
import { signedMoney } from '../../utils/orderAdjustments.js'

/** «−250.00 SYP»: a line added to or taken off the sum shows its sign, 0 shows none. */
function moneyText(amount, signed = false) {
  if (amount !== 0 && (signed || amount < 0)) return `${signedMoney(amount)} SYP`
  return `${amount.toFixed(2)} SYP`
}

function Block({ title, children }) {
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
 * One line of a block. `total` is the block's own result («المطلوب نقداً من الزبون»), `subtotal`
 * a sum on the way to it; `amountNode` replaces the plain amount, and `children` go under the label.
 */
function Line({ label, hint, amount, signed, kind, tone = 'text-slate-900', amountNode, children }) {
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
        className={`!m-0 shrink-0 whitespace-nowrap ${kind === 'total' ? 'text-base' : 'text-sm'} ${
          strong ? 'font-semibold' : 'font-medium'
        } ${tone}`}
      >
        {amountNode ?? (
          <span className="tabular-nums" dir="ltr">
            {moneyText(amount, signed)}
          </span>
        )}
      </dd>
    </div>
  )
}

/**
 * @param {{
 *   detail: NonNullable<ReturnType<typeof import('../../utils/orderDetail.js').normalizeOrderDetail>>
 *   statement: NonNullable<ReturnType<typeof import('../../utils/orderStatement.js').orderStatement>>
 *   contract: ReturnType<typeof import('../../utils/orderContract.js').contractBreakdown>
 *   feeParts: import('../../utils/orderDeliveryFee.js').DeliveryFeePart[]
 *   walletPath: string | null — where the customer's balance came from; null leaves the amount plain
 *   onWalletOpen: (event: import('react').MouseEvent) => void
 *   onEditDeliveryFee: (part: import('../../utils/orderDeliveryFee.js').DeliveryFeePart) => void
 * }} props
 */
export function OrderMoneyStatement({
  detail,
  statement,
  contract,
  feeParts,
  walletPath,
  onWalletOpen,
  onEditDeliveryFee,
}) {
  const { t } = useTranslation('pages')
  const { cancelled, customer, merchant, taswouk } = statement
  // Shown in <bdi>: an Arabic name in the English page must not reorder the amount after it.
  const storeName = (name) => name || t('shared.emDash')
  const manyStores = (contract?.stores.length ?? 0) > 1

  return (
    <div className="flex flex-col gap-3">
      {cancelled !== 'none' ? (
        <Alert
          type="warning"
          showIcon
          message={t(cancelled === 'all' ? 'orders.statement.cancelledAll' : 'orders.statement.cancelledSome')}
        />
      ) : null}

      <Block title={t('orders.statement.customerTitle')}>
        <Line label={t('orders.statement.products')} amount={customer.products} />
        {customer.discount !== 0 || detail.couponCode ? (
          <Line label={t('orders.detail.discount')} amount={customer.discount} signed>
            {detail.couponCode ? (
              <Tag color="blue" className="!m-0">
                {t('orders.detail.coupon')}: {detail.couponCode}
                {detail.discountPercent > 0 ? ` (${detail.discountPercent}%)` : ''}
              </Tag>
            ) : null}
          </Line>
        ) : null}
        {customer.progressiveDiscount !== 0 || detail.progressiveCouponCode ? (
          <Line label={t('orders.detail.progressiveDiscount')} amount={customer.progressiveDiscount} signed>
            {detail.progressiveCouponCode ? (
              <Tag color="purple" className="!m-0">
                {detail.progressiveCouponCode}
                {detail.progressiveTierApplied != null
                  ? ` · ${t('orders.detail.progressiveTier')} ${detail.progressiveTierApplied}`
                  : ''}
              </Tag>
            ) : null}
          </Line>
        ) : null}
        {customer.adjustment !== 0 ? (
          <Line
            label={t('orders.adjustments.label')}
            hint={t('orders.adjustments.rowHint')}
            amount={customer.adjustment}
            signed
          />
        ) : null}
        {feeParts.length > 0 || customer.deliveryFee !== 0 ? (
          <Line
            label={t('orders.deliveryFee.label')}
            hint={t('orders.deliveryFee.rowHint')}
            amount={customer.deliveryFee}
            signed
          >
            {feeParts.length > 1
              ? feeParts.map((part) => (
                  <Tag key={part.orderId} className="!m-0 inline-flex items-center gap-1">
                    <bdi>{storeName(part.storeName)}</bdi>: {part.fee.toFixed(2)} SYP
                    {part.canEdit ? (
                      <Tooltip title={t('orders.deliveryFee.editTo', { store: storeName(part.storeName) })}>
                        <Button
                          type="text"
                          size="small"
                          icon={<EditOutlined />}
                          aria-label={t('orders.deliveryFee.editTo', { store: storeName(part.storeName) })}
                          onClick={() => onEditDeliveryFee(part)}
                        />
                      </Tooltip>
                    ) : null}
                  </Tag>
                ))
              : feeParts[0]?.canEdit
                ? (
                    <Button
                      type="link"
                      size="small"
                      icon={<EditOutlined />}
                      className="!px-0"
                      onClick={() => onEditDeliveryFee(feeParts[0])}
                    >
                      {t('orders.deliveryFee.edit')}
                    </Button>
                  )
                : null}
          </Line>
        ) : null}
        <Line
          label={t('orders.statement.orderValue')}
          hint={t('orders.statement.orderValueHint')}
          amount={customer.orderValue}
          kind="subtotal"
        />
        {customer.wallet !== 0 ? (
          // «رصيد التطبيق» (owner, 2026-12-15): the customer's Taswouk balance, not cash — linked to
          // where that balance came from.
          <Line
            label={t('orders.statement.wallet')}
            hint={t('orders.statement.walletHint')}
            amount={customer.wallet}
            signed
            amountNode={
              walletPath ? (
                <Link
                  to={walletPath}
                  title={t('customer.walletOpen')}
                  className="inline-flex items-center gap-1 text-[#FF7D29] hover:underline"
                  onClick={onWalletOpen}
                >
                  <WalletOutlined aria-hidden />
                  <span className="tabular-nums" dir="ltr">
                    {moneyText(customer.wallet, true)}
                  </span>
                </Link>
              ) : undefined
            }
          />
        ) : null}
        {customer.deposit !== 0 ? (
          <Line
            label={t('orders.statement.deposit')}
            hint={t('orders.statement.depositHint')}
            amount={customer.deposit}
            signed
          />
        ) : null}
        {customer.difference !== 0 ? (
          <Line
            label={t('orders.statement.difference')}
            hint={t('orders.statement.differenceHint')}
            amount={customer.difference}
            signed
          />
        ) : null}
        {detail.isExternal ? (
          // Priced later by purchase batch: its total is not yet cash on delivery.
          <Line label={t('orders.detail.total')} amount={customer.due} kind="total" />
        ) : (
          <Line
            label={t('orders.statement.customerDue')}
            hint={t('orders.statement.customerDueHint')}
            amount={customer.due}
            kind="total"
            tone="text-emerald-700"
          />
        )}
      </Block>

      {merchant && contract ? (
        <Block title={t('orders.statement.merchantTitle')}>
          <Line
            label={t('orders.statement.merchantProducts')}
            hint={t('orders.statement.merchantProductsHint')}
            amount={merchant.products}
          />
          <Line
            label={t('orders.statement.fee')}
            hint={t(merchant.fee !== 0 ? 'orders.statement.feeHintMerchant' : 'orders.statement.feeHintCustomer')}
            amount={merchant.fee}
            signed
          >
            {contract.stores.map((store) => (
              <Tag key={store.key} color={store.feeMode === 'merchant' ? 'blue' : 'gold'} className="!m-0">
                {manyStores ? (
                  <>
                    <bdi>{storeName(store.name)}</bdi>:{' '}
                  </>
                ) : null}
                {store.percent}% · {t(`stores.feeMode.${store.feeMode}Short`)}
                {manyStores && store.merchantFee > 0 ? ` · ${store.merchantFee.toFixed(2)} SYP` : ''}
              </Tag>
            ))}
          </Line>
          {merchant.adjustment !== 0 ? (
            <Line
              label={t('orders.statement.merchantAdjustment')}
              hint={t('orders.statement.merchantAdjustmentHint')}
              amount={merchant.adjustment}
              signed
            />
          ) : null}
          <Line
            label={t('orders.statement.merchantDue')}
            hint={t('orders.statement.merchantDueHint')}
            amount={merchant.due}
            kind="total"
            tone="text-blue-700"
          >
            {manyStores
              ? contract.stores.map((store) => (
                  <Tag key={store.key} color="blue" className="!m-0">
                    <bdi>{storeName(store.name)}</bdi>: {(store.storeTotal ?? 0).toFixed(2)} SYP
                  </Tag>
                ))
              : null}
          </Line>
        </Block>
      ) : null}

      {taswouk ? (
        <Block title={t('orders.statement.taswoukTitle')}>
          <Line label={t('orders.statement.collected')} amount={taswouk.collected} />
          <Line label={t('orders.statement.paid')} amount={taswouk.paid} signed />
          <Line
            label={t('orders.statement.left')}
            hint={t('orders.statement.leftHint')}
            amount={taswouk.left}
            kind="total"
            tone={taswouk.left < 0 ? 'text-red-700' : 'text-amber-700'}
          >
            {/* Why it is that much: the fee, less what Taswouk covered. */}
            {taswouk.terms.map((term) => (
              <Tag key={term.key} className="!m-0">
                {t(`orders.statement.terms.${term.key}`)}{' '}
                <span className="tabular-nums" dir="ltr">
                  {signedMoney(term.amount)}
                </span>
              </Tag>
            ))}
          </Line>
        </Block>
      ) : null}
    </div>
  )
}
