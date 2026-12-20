import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { Alert, Button as AntButton, Checkbox, InputNumber, Modal, Segmented, Typography, message } from 'antd'
import * as storeService from '../../services/storeService.js'
import { parseBulkOfferValue } from '../../utils/bulkOffer.js'
import { normalizeCurrency } from '../../utils/storePricing.js'
import { queryKeys } from '../../query/queryKeys.js'
import { showSkippedProducts } from './showSkippedProducts.jsx'

/**
 * One offer on every product of the store — percent or a fixed amount — or every
 * offer taken off. The caller remounts it per opening (a `key`), which clears it.
 *
 * `feeExempt` (the admin's view only; null hides it) is whether the store carries no app percentage
 * now. Ticked, it stays off while the offer runs and comes back when the offer is taken off.
 *
 * @param {{
 *   open: boolean, storeId: number | string, storeName: string, currency: string, onClose: () => void
 *   feeExempt?: boolean | null
 *   contractPercent?: number
 *   onFeeExemptChange?: (feeExempt: boolean) => void
 * }} props
 */
export function StoreOfferModal({
  open,
  storeId,
  storeName,
  currency,
  onClose,
  feeExempt = null,
  contractPercent = 0,
  onFeeExemptChange,
}) {
  const { t } = useTranslation('pages')
  const queryClient = useQueryClient()
  const [type, setType] = useState(/** @type {'percent' | 'amount'} */ ('percent'))
  const [raw, setRaw] = useState(/** @type {number | null} */ (null))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(/** @type {'apply' | 'remove' | null} */ (null))
  const [exempt, setExempt] = useState(Boolean(feeExempt))
  const usd = normalizeCurrency(currency) === 'USD'

  const run = async (action, value) => {
    setBusy(action)
    try {
      const result = await storeService.storeOffer(storeId, {
        action,
        discountType: type,
        value,
        feeExempt: feeExempt == null ? undefined : exempt,
      })
      // As the server left it: an offer that reached no product changes nothing.
      if (action === 'remove') onFeeExemptChange?.(false)
      else if (feeExempt != null && result.updated.length) onFeeExemptChange?.(exempt)
      await queryClient.invalidateQueries({ queryKey: queryKeys.products.root })
      if (result.updated.length) {
        message.success(
          action === 'apply'
            ? t('stores.wholeStore.offerDone', { count: result.updated.length })
            : t('stores.wholeStore.offerRemoved', { count: result.updated.length }),
        )
      }
      showSkippedProducts(
        t('stores.wholeStore.skippedTitle', { count: result.skipped.length }),
        result.skipped,
      )
      onClose()
    } catch (e) {
      message.error(e?.message ?? t('stores.wholeStore.error'))
    } finally {
      setBusy(null)
    }
  }

  const apply = () => {
    const value = parseBulkOfferValue(type, raw)
    if (value == null) {
      setError(
        type === 'percent'
          ? t('products.list.bulkOfferInvalidPercent')
          : t('products.list.bulkOfferInvalidAmount'),
      )
      return
    }
    run('apply', value)
  }

  const remove = () => {
    Modal.confirm({
      title: t('stores.wholeStore.offerRemoveTitle'),
      content: t('stores.wholeStore.offerRemoveConfirm', { store: storeName }),
      okText: t('stores.wholeStore.offerRemove'),
      okButtonProps: { danger: true },
      cancelText: t('shared.cancel'),
      onOk: () => run('remove'),
    })
  }

  return (
    <Modal
      open={open}
      title={t('stores.wholeStore.offerTitle', { store: storeName })}
      onCancel={() => busy == null && onClose()}
      maskClosable={busy == null}
      destroyOnHidden
      footer={[
        <AntButton key="remove" danger disabled={busy != null} loading={busy === 'remove'} onClick={remove}>
          {t('stores.wholeStore.offerRemove')}
        </AntButton>,
        <AntButton key="cancel" disabled={busy != null} onClick={onClose}>
          {t('shared.cancel')}
        </AntButton>,
        <AntButton key="apply" type="primary" disabled={busy != null} loading={busy === 'apply'} onClick={apply}>
          {t('stores.wholeStore.offerApply')}
        </AntButton>,
      ]}
    >
      <div className="flex flex-col gap-4">
        <Segmented
          block
          value={type}
          onChange={(v) => {
            setType(/** @type {'percent' | 'amount'} */ (v))
            setError(null)
          }}
          options={[
            { value: 'percent', label: t('products.list.bulkOfferPercent') },
            { value: 'amount', label: t('products.list.bulkOfferAmount') },
          ]}
        />
        <div>
          <Typography.Text strong>{t('products.list.bulkOfferValue')}</Typography.Text>
          <InputNumber
            autoFocus
            className="mt-1 w-full"
            min={0}
            max={type === 'percent' ? 99.99 : undefined}
            step={type === 'percent' ? 1 : usd ? 1 : 100}
            suffix={type === 'percent' ? '%' : usd ? '$' : 'ل.س'}
            value={raw}
            status={error ? 'error' : undefined}
            onChange={(v) => {
              setRaw(v)
              setError(null)
            }}
            onPressEnter={apply}
          />
          <Typography.Text type={error ? 'danger' : 'secondary'} className="mt-1 block text-xs">
            {error ??
              (type === 'percent'
                ? t('products.list.bulkOfferPercentHint')
                : t('products.list.bulkOfferAmountHint'))}
          </Typography.Text>
        </div>
        {feeExempt == null ? null : (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3">
            <Checkbox checked={exempt} onChange={(e) => setExempt(e.target.checked)}>
              <span className="font-medium">{t('feeExempt.storeLabel')}</span>
            </Checkbox>
            <p className="mt-1 text-xs text-slate-600">
              {contractPercent > 0
                ? t('feeExempt.storeHint', { percent: contractPercent })
                : t('feeExempt.storeNoFee')}
            </p>
          </div>
        )}
        <Alert type="info" showIcon title={t('stores.wholeStore.offerNote')} />
      </div>
    </Modal>
  )
}
