// «العربون» on one store part of an order (owner, 2026-12-09): what the customer paid ahead, what
// the driver still collects, and every deposit recorded — voided ones struck through with their
// reason, refunded ones marked as returned to the wallet. Admin only, as the API is.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Spin, Table, Tag, message } from 'antd'
import { PaperClipOutlined, WalletOutlined } from '@ant-design/icons'
import { getOrderDeposits, voidOrderDeposit } from '../../services/orderService.js'
import { queryClient } from '../../query/queryClient.js'
import { queryKeys } from '../../query/queryKeys.js'
import { CancelReasonModal } from './CancelReasonModal.jsx'
import {
  canVoidDeposit,
  depositMethodLabel,
  liveDepositTotal,
  normalizeDeposits,
} from '../../utils/orderDeposits.js'

/** @param {number} value */
function money(value) {
  return Number(value).toFixed(2)
}

/** @param {string | null} value */
function when(value) {
  return value ? new Date(value).toLocaleString() : ''
}

/**
 * @param {{
 *   part: import('../../utils/orderDeposits.js').DepositPart
 *   isAdmin: boolean
 *   showStoreName?: boolean
 *   disabled?: boolean
 *   onRecord: (part: import('../../utils/orderDeposits.js').DepositPart) => void
 * }} props
 */
export function OrderDepositsPanel({ part, isAdmin, showStoreName = false, disabled = false, onRecord }) {
  const { t } = useTranslation('pages')
  const [voidTarget, setVoidTarget] = useState(
    /** @type {import('../../utils/orderDeposits.js').OrderDeposit | null} */ (null),
  )
  // Kept after the dialog closes so its title does not change while it fades out.
  const [voidOpen, setVoidOpen] = useState(false)

  // A pending row cannot hold a deposit yet, so it is not asked.
  const depositsQuery = useQuery({
    queryKey: queryKeys.orders.deposits(part.orderId),
    queryFn: async ({ signal }) => normalizeDeposits(await getOrderDeposits(part.orderId, { signal })),
    enabled: isAdmin && part.status !== 'pending',
    retry: false,
  })
  const deposits = depositsQuery.data?.results ?? []
  const depositAmount =
    depositsQuery.data?.depositAmount ?? part.depositAmount ?? liveDepositTotal(deposits)

  // Nothing to say: no deposit on it and none can be recorded now.
  if (!part.canRecord && !(depositAmount > 0) && deposits.length === 0) return null

  const handleVoid = async (reason) => {
    if (!voidTarget) return false
    try {
      await voidOrderDeposit(part.orderId, voidTarget.id, reason)
      message.success(t('orders.deposits.voidSuccess'))
      return true
    } catch (err) {
      const detailText = err && typeof err === 'object' && 'message' in err ? String(err.message) : ''
      message.error(detailText ? `${t('orders.deposits.voidError')} ${detailText}` : t('orders.deposits.voidError'))
      return false
    } finally {
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
    }
  }

  const columns = [
    {
      title: t('orders.deposits.colAmount'),
      key: 'amount',
      width: 150,
      render: (_value, deposit) => (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span
            className={`tabular-nums ${deposit.state === 'voided' ? 'text-slate-400 line-through' : 'font-medium'}`}
            dir="ltr"
          >
            {money(deposit.amount)} SYP
          </span>
          {deposit.state === 'voided' ? (
            <Tag className="!m-0">{t('orders.deposits.voided')}</Tag>
          ) : deposit.state === 'refunded' ? (
            <Tag color="blue" className="!m-0">{t('orders.deposits.refunded')}</Tag>
          ) : null}
        </span>
      ),
    },
    {
      title: t('orders.deposits.colMethod'),
      key: 'method',
      width: 140,
      render: (_value, deposit) => (
        <span className={deposit.state === 'voided' ? 'text-slate-400 line-through' : ''}>
          {depositMethodLabel(deposit, t) || t('shared.emDash')}
        </span>
      ),
    },
    {
      title: t('orders.deposits.colRecordedBy'),
      key: 'recordedBy',
      width: 130,
      render: (_value, deposit) => deposit.recordedBy?.name || t('shared.emDash'),
    },
    {
      title: t('orders.deposits.colRecordedAt'),
      key: 'recordedAt',
      width: 150,
      render: (_value, deposit) => (
        <span className="text-xs text-slate-600">{when(deposit.recordedAt) || t('shared.emDash')}</span>
      ),
    },
    {
      title: t('orders.deposits.colReceipt'),
      key: 'receipt',
      width: 100,
      render: (_value, deposit) =>
        deposit.receiptUrl ? (
          <a href={deposit.receiptUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1">
            <PaperClipOutlined />
            {t('orders.deposits.openReceipt')}
          </a>
        ) : (
          t('shared.emDash')
        ),
    },
    {
      title: t('orders.deposits.colNote'),
      key: 'note',
      render: (_value, deposit) => (
        <div className="min-w-[140px] space-y-0.5 text-xs">
          {deposit.note ? (
            <p className="whitespace-pre-line break-words text-slate-700" dir="auto">
              {deposit.note}
            </p>
          ) : null}
          {deposit.state === 'voided' ? (
            <>
              {deposit.voidReason ? (
                <p className="whitespace-pre-line break-words text-red-700" dir="auto">
                  {t('orders.deposits.voidReason', { reason: deposit.voidReason })}
                </p>
              ) : null}
              <p className="text-slate-500">
                {t('orders.deposits.voidedBy', {
                  by: deposit.voidedBy?.name || t('shared.emDash'),
                  at: when(deposit.voidedAt),
                })}
              </p>
            </>
          ) : deposit.state === 'refunded' ? (
            <p className="text-slate-500">{t('orders.deposits.refundedAt', { at: when(deposit.refundedAt) })}</p>
          ) : null}
          {!deposit.note && deposit.state === 'live' ? <span className="text-slate-400">—</span> : null}
        </div>
      ),
    },
    {
      title: '',
      key: 'actions',
      width: 72,
      align: 'center',
      render: (_value, deposit) =>
        canVoidDeposit(deposit, { isAdmin, status: part.status }) ? (
          <Button
            type="link"
            danger
            size="small"
            disabled={disabled}
            aria-label={t('orders.deposits.voidAria', { amount: money(deposit.amount) })}
            onClick={() => {
              setVoidTarget(deposit)
              setVoidOpen(true)
            }}
          >
            {t('orders.deposits.void')}
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="font-semibold text-slate-800">
            {showStoreName && part.storeName
              ? t('orders.deposits.titleStore', { store: part.storeName })
              : t('orders.deposits.title')}
          </span>
          {depositAmount > 0 ? (
            <span className="font-medium text-emerald-700 tabular-nums">
              {t('orders.deposits.amountLine', { amount: money(depositAmount) })}
            </span>
          ) : null}
          {part.status !== 'cancelled' ? (
            <span className="text-slate-700 tabular-nums">
              {t('orders.deposits.remainingLine', { amount: money(part.remaining) })}
            </span>
          ) : null}
        </div>
        {part.canRecord ? (
          <Button size="small" icon={<WalletOutlined />} disabled={disabled} onClick={() => onRecord(part)}>
            {t('orders.deposits.action')}
          </Button>
        ) : null}
      </div>

      {depositsQuery.isLoading ? (
        <Spin size="small" />
      ) : depositsQuery.isError ? (
        <Alert
          type="error"
          showIcon
          title={t('orders.deposits.loadError')}
          description={depositsQuery.error?.message}
          action={
            <Button size="small" onClick={() => depositsQuery.refetch()}>
              {t('shared.retry')}
            </Button>
          }
        />
      ) : deposits.length > 0 ? (
        <Table
          size="small"
          rowKey="id"
          pagination={false}
          dataSource={deposits}
          columns={columns}
          scroll={{ x: 'max-content' }}
        />
      ) : (
        <p className="text-xs text-slate-500">{t('orders.deposits.empty')}</p>
      )}

      <CancelReasonModal
        open={voidOpen}
        title={voidTarget ? t('orders.deposits.voidTitle', { amount: money(voidTarget.amount) }) : ''}
        description={t('orders.deposits.voidDesc')}
        okText={t('orders.deposits.voidOk')}
        cancelText={t('shared.back')}
        label={t('orders.deposits.voidLabel')}
        placeholder={t('orders.deposits.voidPlaceholder')}
        hint={t('orders.deposits.voidHint')}
        onSubmit={handleVoid}
        onClose={() => setVoidOpen(false)}
      />
    </div>
  )
}
