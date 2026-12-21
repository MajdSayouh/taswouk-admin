// The order's money as the admin reads it, in three blocks that each add up on their own: what the
// customer pays, what the merchant is owed, and the cash left for Taswouk. Every line carries its
// sign, a line that has no amount is left out, and the longer explanations sit behind the (i).
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Alert, Button, Tag, Tooltip } from 'antd'
import { EditOutlined, WalletOutlined } from '@ant-design/icons'
import { signedMoney } from '../../utils/orderAdjustments.js'
import { moneyText } from '../../utils/moneyText.js'
import { CurrencyNote, MoneyBlock, MoneyLine } from './MoneyLines.jsx'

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

      <CurrencyNote />

      <MoneyBlock title={t('orders.statement.customerTitle')}>
        <MoneyLine label={t('orders.statement.products')} amount={customer.products} />
        {customer.discount !== 0 || detail.couponCode ? (
          <MoneyLine label={t('orders.detail.discount')} amount={customer.discount} signed>
            {detail.couponCode ? (
              <Tag color="blue" className="!m-0">
                {t('orders.detail.coupon')}: {detail.couponCode}
                {detail.discountPercent > 0 ? ` (${detail.discountPercent}%)` : ''}
              </Tag>
            ) : null}
          </MoneyLine>
        ) : null}
        {customer.progressiveDiscount !== 0 || detail.progressiveCouponCode ? (
          <MoneyLine label={t('orders.detail.progressiveDiscount')} amount={customer.progressiveDiscount} signed>
            {detail.progressiveCouponCode ? (
              <Tag color="purple" className="!m-0">
                {detail.progressiveCouponCode}
                {detail.progressiveTierApplied != null
                  ? ` · ${t('orders.detail.progressiveTier')} ${detail.progressiveTierApplied}`
                  : ''}
              </Tag>
            ) : null}
          </MoneyLine>
        ) : null}
        {customer.adjustment !== 0 ? (
          <MoneyLine
            label={t('orders.adjustments.label')}
            hint={t('orders.adjustments.rowHint')}
            amount={customer.adjustment}
            signed
          />
        ) : null}
        {feeParts.length > 0 || customer.deliveryFee !== 0 ? (
          <MoneyLine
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
          </MoneyLine>
        ) : null}
        <MoneyLine
          label={t('orders.statement.orderValue')}
          hint={t('orders.statement.orderValueHint')}
          amount={customer.orderValue}
          kind="subtotal"
        />
        {customer.wallet !== 0 ? (
          // «رصيد التطبيق» (owner, 2026-12-15): the customer's Taswouk balance, not cash — linked to
          // where that balance came from.
          <MoneyLine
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
          <MoneyLine
            label={t('orders.statement.deposit')}
            hint={t('orders.statement.depositHint')}
            amount={customer.deposit}
            signed
          />
        ) : null}
        {customer.difference !== 0 ? (
          <MoneyLine
            label={t('orders.statement.difference')}
            hint={t('orders.statement.differenceHint')}
            amount={customer.difference}
            signed
          />
        ) : null}
        {detail.isExternal ? (
          // Priced later by purchase batch: its total is not yet cash on delivery.
          <MoneyLine label={t('orders.detail.total')} amount={customer.due} kind="total" />
        ) : (
          <MoneyLine
            label={t('orders.statement.customerDue')}
            hint={t('orders.statement.customerDueHint')}
            amount={customer.due}
            kind="total"
            tone="text-emerald-700"
          />
        )}
      </MoneyBlock>

      {merchant && contract ? (
        <MoneyBlock title={t('orders.statement.merchantTitle')}>
          <MoneyLine
            label={t('orders.statement.merchantProducts')}
            hint={t('orders.statement.merchantProductsHint')}
            amount={merchant.products}
          />
          <MoneyLine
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
          </MoneyLine>
          {merchant.adjustment !== 0 ? (
            <MoneyLine
              label={t('orders.statement.merchantAdjustment')}
              hint={t('orders.statement.merchantAdjustmentHint')}
              amount={merchant.adjustment}
              signed
            />
          ) : null}
          <MoneyLine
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
          </MoneyLine>
        </MoneyBlock>
      ) : null}

      {taswouk ? (
        <MoneyBlock title={t('orders.statement.taswoukTitle')}>
          <MoneyLine label={t('orders.statement.collected')} amount={taswouk.collected} />
          <MoneyLine label={t('orders.statement.paid')} amount={taswouk.paid} signed />
          <MoneyLine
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
          </MoneyLine>
        </MoneyBlock>
      ) : null}
    </div>
  )
}
