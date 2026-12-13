// «مبلغ إضافي» on one store part of an order (owner, 2026-12-13): every amount written on its
// e-invoice — voided ones struck through with their reason — their sum inside what the customer
// pays, and the buttons to write one or void one while the part is not yet delivered. Admin only.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Table, Tag, message } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { voidOrderAdjustment } from '../../services/orderService.js'
import { queryClient } from '../../query/queryClient.js'
import { queryKeys } from '../../query/queryKeys.js'
import { CancelReasonModal } from './CancelReasonModal.jsx'
import { canVoidAdjustment, liveAdjustmentTotal, signedMoney } from '../../utils/orderAdjustments.js'

/** @param {string | null} value */
function when(value) {
  return value ? new Date(value).toLocaleString() : ''
}

/**
 * @param {{
 *   part: import('../../utils/orderAdjustments.js').AdjustmentPart
 *   showStoreName?: boolean
 *   disabled?: boolean
 *   onAdd: (part: import('../../utils/orderAdjustments.js').AdjustmentPart) => void
 * }} props
 */
export function OrderAdjustmentsPanel({ part, showStoreName = false, disabled = false, onAdd }) {
  const { t } = useTranslation('pages')
  const [voidTarget, setVoidTarget] = useState(
    /** @type {import('../../utils/orderAdjustments.js').OrderAdjustment | null} */ (null),
  )
  // Kept after the dialog closes so its title does not change while it fades out.
  const [voidOpen, setVoidOpen] = useState(false)
  const rows = part.adjustments
  const sum = liveAdjustmentTotal(rows)

  const handleVoid = async (reason) => {
    if (!voidTarget) return false
    try {
      await voidOrderAdjustment(part.orderId, voidTarget.id, reason)
      message.success(t('orders.adjustments.voidSuccess'))
      return true
    } catch (err) {
      const detailText = err && typeof err === 'object' && 'message' in err ? String(err.message) : ''
      message.error(
        detailText ? `${t('orders.adjustments.voidError')} ${detailText}` : t('orders.adjustments.voidError'),
      )
      return false
    } finally {
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
    }
  }

  const columns = [
    {
      title: t('orders.adjustments.colDescription'),
      key: 'description',
      render: (_value, row) => (
        <div className="min-w-[160px] space-y-0.5">
          <p
            className={`whitespace-pre-line break-words ${row.live ? 'text-slate-800' : 'text-slate-400 line-through'}`}
            dir="auto"
          >
            {row.description}
          </p>
          {!row.live ? (
            <>
              {row.voidReason ? (
                <p className="whitespace-pre-line break-words text-xs text-red-700" dir="auto">
                  {t('orders.adjustments.voidReason', { reason: row.voidReason })}
                </p>
              ) : null}
              <p className="text-xs text-slate-500">
                {t('orders.adjustments.voidedBy', {
                  by: row.voidedBy?.name || t('shared.emDash'),
                  at: when(row.voidedAt),
                })}
              </p>
            </>
          ) : null}
        </div>
      ),
    },
    {
      title: t('orders.adjustments.colAmount'),
      key: 'amount',
      width: 150,
      render: (_value, row) => (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span
            className={`tabular-nums ${
              !row.live ? 'text-slate-400 line-through' : row.amount < 0 ? 'font-medium text-red-700' : 'font-medium text-emerald-700'
            }`}
            dir="ltr"
          >
            {signedMoney(row.amount)} SYP
          </span>
          {!row.live ? <Tag className="!m-0">{t('orders.adjustments.voided')}</Tag> : null}
        </span>
      ),
    },
    {
      title: t('orders.adjustments.colBeneficiary'),
      key: 'beneficiary',
      width: 100,
      render: (_value, row) =>
        row.beneficiary ? (
          <Tag color={row.beneficiary === 'merchant' ? 'blue' : 'gold'} className="!m-0">
            {t(`orders.adjustments.beneficiaryLabel.${row.beneficiary}`)}
          </Tag>
        ) : (
          t('shared.emDash')
        ),
    },
    {
      title: t('orders.adjustments.colCreatedBy'),
      key: 'createdBy',
      width: 150,
      render: (_value, row) => (
        <div className="text-xs">
          <p className="text-slate-700">{row.createdBy?.name || t('shared.emDash')}</p>
          <p className="text-slate-500">{when(row.createdAt)}</p>
        </div>
      ),
    },
    {
      title: '',
      key: 'actions',
      width: 72,
      align: 'center',
      render: (_value, row) =>
        canVoidAdjustment(row, part) ? (
          <Button
            type="link"
            danger
            size="small"
            disabled={disabled}
            aria-label={t('orders.adjustments.voidAria', { amount: signedMoney(row.amount) })}
            onClick={() => {
              setVoidTarget(row)
              setVoidOpen(true)
            }}
          >
            {t('orders.adjustments.void')}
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
              ? t('orders.adjustments.titleStore', { store: part.storeName })
              : t('orders.adjustments.title')}
          </span>
          {sum !== 0 ? (
            <span className="font-medium tabular-nums text-slate-700">
              {t('orders.adjustments.sumLine', { amount: signedMoney(sum) })}
            </span>
          ) : null}
        </div>
        {part.canEdit ? (
          <Button size="small" icon={<PlusOutlined />} disabled={disabled} onClick={() => onAdd(part)}>
            {t('orders.adjustments.action')}
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-slate-500">{t('orders.adjustments.panelHint')}</p>

      {rows.length > 0 ? (
        <Table
          size="small"
          rowKey="id"
          pagination={false}
          dataSource={rows}
          columns={columns}
          scroll={{ x: 'max-content' }}
        />
      ) : (
        <p className="text-xs text-slate-500">{t('orders.adjustments.empty')}</p>
      )}

      <CancelReasonModal
        open={voidOpen}
        title={voidTarget ? t('orders.adjustments.voidTitle', { amount: signedMoney(voidTarget.amount) }) : ''}
        description={t('orders.adjustments.voidDesc')}
        okText={t('orders.adjustments.voidOk')}
        cancelText={t('shared.back')}
        label={t('orders.adjustments.voidLabel')}
        placeholder={t('orders.adjustments.voidPlaceholder')}
        hint={t('orders.adjustments.voidHint')}
        onSubmit={handleVoid}
        onClose={() => setVoidOpen(false)}
      />
    </div>
  )
}
