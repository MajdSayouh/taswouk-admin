import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Modal, Tag, message } from 'antd'
import { PercentageOutlined, RiseOutlined, UndoOutlined } from '@ant-design/icons'
import * as storeService from '../../services/storeService.js'
import { queryKeys } from '../../query/queryKeys.js'
import { formatRelativeTime } from '../../utils/relativeTime.js'
import { formatSignedPercent } from '../../utils/storePricing.js'
import { Card } from '../ui/Card'
import { Button } from '../ui/Button'
import { StoreOfferModal } from './StoreOfferModal.jsx'
import { StorePriceChangeModal } from './StorePriceChangeModal.jsx'
import { showSkippedProducts } from './showSkippedProducts.jsx'

/**
 * The whole store at once, on the store page: an offer on every product (admin
 * or the store's seller) and every price moved by a percent (admin only), with
 * the latest price changes and an undo for the newest.
 *
 * `feeExempt` and `contractPercent` are the store's as loaded: the app's percentage may be left off
 * the whole store while its offer runs (owner, 2026-12-20), which is chosen in the offer dialog and
 * shown here until it ends.
 *
 * @param {{
 *   storeId: number | string, storeName?: string, currency?: string, isAdmin: boolean
 *   feeExempt?: boolean, contractPercent?: number
 * }} props
 */
export function StorePricingCard({
  storeId,
  storeName = '',
  currency = 'SYP',
  isAdmin,
  feeExempt: savedFeeExempt = false,
  contractPercent = 0,
}) {
  const { t } = useTranslation('pages')
  const queryClient = useQueryClient()
  const [offerOpen, setOfferOpen] = useState(0)
  const [priceOpen, setPriceOpen] = useState(0)
  const [undoing, setUndoing] = useState(false)
  const [feeExempt, setFeeExempt] = useState(savedFeeExempt)

  const adjustmentsKey = [...queryKeys.stores.detail(storeId), 'priceAdjustments']
  const adjustmentsQuery = useQuery({
    queryKey: adjustmentsKey,
    queryFn: () => storeService.listStorePriceAdjustments(storeId),
    enabled: isAdmin,
  })
  const adjustments = adjustmentsQuery.data ?? []

  const changeFeeExempt = (next) => {
    setFeeExempt(next)
    // Not refetched now: the store form on this page refills itself from a fresh copy of the store,
    // and would drop whatever the admin typed there and has not saved.
    queryClient.invalidateQueries({
      queryKey: queryKeys.stores.detail(storeId),
      refetchType: 'none',
    })
  }

  const endFeeExemption = () => {
    Modal.confirm({
      title: t('feeExempt.storeEnd'),
      content: t('feeExempt.storeEndConfirm'),
      okText: t('feeExempt.storeEnd'),
      cancelText: t('shared.cancel'),
      onOk: async () => {
        try {
          await storeService.endStoreFeeExemption(storeId)
          changeFeeExempt(false)
          queryClient.invalidateQueries({ queryKey: queryKeys.products.root })
          message.success(t('feeExempt.storeEnded'))
        } catch (e) {
          message.error(e?.message ?? t('stores.wholeStore.error'))
        }
      },
    })
  }

  const undo = (adjustment) => {
    Modal.confirm({
      title: t('stores.wholeStore.undoTitle', { percent: formatSignedPercent(adjustment.percent) }),
      content: t('stores.wholeStore.undoConfirm'),
      okText: t('stores.wholeStore.undo'),
      cancelText: t('shared.cancel'),
      onOk: async () => {
        setUndoing(true)
        try {
          const result = await storeService.undoStorePriceChange(storeId, adjustment.id)
          message.success(t('stores.wholeStore.undoDone', { count: result.restored.length }))
          showSkippedProducts(
            t('stores.wholeStore.undoSkippedTitle', { count: result.skipped.length }),
            result.skipped,
          )
        } catch (e) {
          message.error(e?.message ?? t('stores.wholeStore.error'))
        } finally {
          setUndoing(false)
          queryClient.invalidateQueries({ queryKey: queryKeys.products.root })
          queryClient.invalidateQueries({ queryKey: adjustmentsKey })
        }
      },
    })
  }

  return (
    <Card title={t('stores.wholeStore.title')}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xl text-xs text-slate-500">
            {isAdmin ? t('stores.wholeStore.hint') : t('stores.wholeStore.hintSeller')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => setOfferOpen((n) => n + 1)}>
              <PercentageOutlined className="me-2" />
              {t('stores.wholeStore.offerButton')}
            </Button>
            {isAdmin ? (
              <Button type="button" variant="secondary" onClick={() => setPriceOpen((n) => n + 1)}>
                <RiseOutlined className="me-2" />
                {t('stores.wholeStore.priceButton')}
              </Button>
            ) : null}
          </div>
        </div>

        {isAdmin && feeExempt ? (
          <Alert
            type="success"
            showIcon
            title={t('feeExempt.storeActive')}
            action={
              <Button type="button" variant="ghost" className="!px-2 !py-1 text-xs" onClick={endFeeExemption}>
                {t('feeExempt.storeEnd')}
              </Button>
            }
          />
        ) : null}

        {isAdmin && adjustments.length ? (
          <div>
            <h3 className="mb-2 text-xs font-semibold text-slate-700">{t('stores.wholeStore.history')}</h3>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {adjustments.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span className="flex flex-wrap items-center gap-2">
                    <Tag color={row.percent > 0 ? 'orange' : 'blue'} className="m-0 font-semibold" dir="ltr">
                      {formatSignedPercent(row.percent)}
                    </Tag>
                    <span>{t('stores.wholeStore.historyProducts', { count: row.productsCount })}</span>
                    <span className="text-xs text-slate-500">
                      {[row.actorName, formatRelativeTime(row.createdAt, t)].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {row.revertedAt ? (
                    <Tag className="m-0">{t('stores.wholeStore.reverted')}</Tag>
                  ) : row.canUndo ? (
                    <Button
                      type="button"
                      variant="ghost"
                      className="!px-2 !py-1 text-xs"
                      loading={undoing}
                      onClick={() => undo(row)}
                    >
                      <UndoOutlined className="me-1" />
                      {t('stores.wholeStore.undo')}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <StoreOfferModal
        key={`offer-${offerOpen}`}
        open={offerOpen > 0}
        storeId={storeId}
        storeName={storeName}
        currency={currency}
        feeExempt={isAdmin ? feeExempt : null}
        contractPercent={contractPercent}
        onFeeExemptChange={changeFeeExempt}
        onClose={() => setOfferOpen(0)}
      />
      {isAdmin ? (
        <StorePriceChangeModal
          key={`price-${priceOpen}`}
          open={priceOpen > 0}
          storeId={storeId}
          storeName={storeName}
          currency={currency}
          onClose={() => setPriceOpen(0)}
        />
      ) : null}
    </Card>
  )
}
