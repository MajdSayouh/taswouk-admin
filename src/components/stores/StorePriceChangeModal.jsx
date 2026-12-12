import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  Button as AntButton,
  InputNumber,
  Modal,
  Segmented,
  Select,
  Table,
  Typography,
  message,
} from 'antd'
import * as storeService from '../../services/storeService.js'
import {
  MAX_INCREASE_PERCENT,
  formatStorePrice,
  normalizeCurrency,
  parsePriceChangePercent,
  roundStepsFor,
} from '../../utils/storePricing.js'
import { queryKeys } from '../../query/queryKeys.js'
import { showSkippedProducts } from './showSkippedProducts.jsx'

/**
 * Moves every price of the store by a percent, up or down, in two steps: a
 * preview the server computes the same way (nothing written), then the change.
 * Editing any field drops the preview, so what is confirmed is what was shown.
 * The caller remounts it per opening (a `key`), which clears it.
 *
 * @param {{ open: boolean, storeId: number | string, storeName: string, currency: string, onClose: () => void }} props
 */
export function StorePriceChangeModal({ open, storeId, storeName, currency, onClose }) {
  const { t } = useTranslation('pages')
  const queryClient = useQueryClient()
  const [direction, setDirection] = useState(/** @type {'increase' | 'decrease'} */ ('increase'))
  const [raw, setRaw] = useState(/** @type {number | null} */ (null))
  const [roundTo, setRoundTo] = useState(0)
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const [busy, setBusy] = useState(/** @type {'preview' | 'apply' | null} */ (null))
  const [preview, setPreview] = useState(
    /** @type {null | ReturnType<typeof import('../../utils/storePricing.js').normalizePriceChangeResult>} */ (null),
  )
  const usd = normalizeCurrency(currency) === 'USD'
  const increase = direction === 'increase'
  const adjustmentsKey = [...queryKeys.stores.detail(storeId), 'priceAdjustments']

  const edit = (fn) => (value) => {
    fn(value)
    setPreview(null)
    setError(null)
  }

  const percent = () => {
    const value = parsePriceChangePercent(direction, raw)
    if (value == null) {
      setError(
        increase
          ? t('stores.wholeStore.invalidIncrease', { max: MAX_INCREASE_PERCENT })
          : t('stores.wholeStore.invalidDecrease'),
      )
    }
    return value
  }

  const runPreview = async () => {
    const value = percent()
    if (value == null) return
    setBusy('preview')
    try {
      setPreview(
        await storeService.previewStorePriceChange(storeId, {
          direction,
          percent: value,
          roundTo: roundTo || null,
        }),
      )
    } catch (e) {
      message.error(e?.message ?? t('stores.wholeStore.error'))
    } finally {
      setBusy(null)
    }
  }

  const apply = async () => {
    const value = percent()
    if (value == null || preview == null) return
    setBusy('apply')
    try {
      const result = await storeService.adjustStorePrices(storeId, {
        direction,
        percent: value,
        roundTo: roundTo || null,
        expectedLastAdjustmentId: preview.lastAdjustmentId,
      })
      message.success(t('stores.wholeStore.priceDone', { count: result.updated.length }))
      showSkippedProducts(
        t('stores.wholeStore.skippedTitle', { count: result.skipped.length }),
        result.skipped,
      )
      onClose()
    } catch (e) {
      // 409: another change landed since the preview (or this one already did,
      // its response lost) — show the history rather than offer to repeat it.
      setPreview(null)
      message.error(e?.message ?? t('stores.wholeStore.error'))
    } finally {
      setBusy(null)
      queryClient.invalidateQueries({ queryKey: queryKeys.products.root })
      queryClient.invalidateQueries({ queryKey: adjustmentsKey })
    }
  }

  const unit = usd ? '$' : 'ل.س'
  const roundOptions = [
    { value: 0, label: usd ? t('stores.wholeStore.roundNoneUsd') : t('stores.wholeStore.roundNoneSyp') },
    ...roundStepsFor(currency).map((step) => ({
      value: step,
      label: t('stores.wholeStore.roundTo', { step: `${step} ${unit}` }),
    })),
  ]

  const priceCell = (before, after) =>
    before == null && after == null ? (
      '—'
    ) : (
      <span className="whitespace-nowrap">
        <span className="text-slate-500 line-through">{formatStorePrice(before, currency)}</span>
        {' ← '}
        <strong>{formatStorePrice(after, currency)}</strong>
      </span>
    )

  return (
    <Modal
      open={open}
      width={640}
      title={t('stores.wholeStore.priceTitle', { store: storeName })}
      onCancel={() => busy == null && onClose()}
      maskClosable={busy == null}
      destroyOnHidden
      footer={[
        <AntButton key="cancel" disabled={busy != null} onClick={onClose}>
          {t('shared.cancel')}
        </AntButton>,
        preview ? (
          <AntButton
            key="apply"
            type="primary"
            danger={!increase}
            disabled={busy != null || preview.updated.length === 0}
            loading={busy === 'apply'}
            onClick={apply}
          >
            {increase
              ? t('stores.wholeStore.confirmIncrease', { count: preview.updated.length })
              : t('stores.wholeStore.confirmDecrease', { count: preview.updated.length })}
          </AntButton>
        ) : (
          <AntButton key="preview" type="primary" disabled={busy != null} loading={busy === 'preview'} onClick={runPreview}>
            {t('stores.wholeStore.preview')}
          </AntButton>
        ),
      ]}
    >
      <div className="flex flex-col gap-4">
        <Segmented
          block
          value={direction}
          onChange={edit((v) => setDirection(/** @type {'increase' | 'decrease'} */ (v)))}
          options={[
            { value: 'increase', label: t('stores.wholeStore.increase') },
            { value: 'decrease', label: t('stores.wholeStore.decrease') },
          ]}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Typography.Text strong>{t('stores.wholeStore.percent')}</Typography.Text>
            <InputNumber
              autoFocus
              className="mt-1 w-full"
              min={0}
              max={increase ? MAX_INCREASE_PERCENT : 99.99}
              step={1}
              precision={2}
              suffix="%"
              value={raw}
              status={error ? 'error' : undefined}
              onChange={edit(setRaw)}
              // Enter previews only: a store-wide change is confirmed by a click.
              onPressEnter={() => (preview ? undefined : runPreview())}
            />
          </div>
          <div>
            <Typography.Text strong>{t('stores.wholeStore.rounding')}</Typography.Text>
            <Select className="mt-1 w-full" value={roundTo} onChange={edit(setRoundTo)} options={roundOptions} />
          </div>
        </div>
        <Typography.Text type={error ? 'danger' : 'secondary'} className="-mt-2 block text-xs">
          {error ?? t('stores.wholeStore.percentHint')}
        </Typography.Text>

        {preview ? (
          <div className="flex flex-col gap-3">
            <Alert
              type={preview.updated.length ? 'warning' : 'error'}
              showIcon
              title={
                preview.updated.length
                  ? t('stores.wholeStore.previewSummary', {
                      count: preview.updated.length,
                      total: preview.total,
                    })
                  : t('stores.wholeStore.previewNothing')
              }
              description={
                <ul className="list-disc space-y-1 ps-5 text-xs">
                  {preview.skipped.length ? (
                    <li>
                      {t('stores.wholeStore.previewSkipped', { count: preview.skipped.length })}{' '}
                      <button
                        type="button"
                        className="text-[#FF7D29] underline"
                        onClick={() =>
                          showSkippedProducts(
                            t('stores.wholeStore.skippedTitle', { count: preview.skipped.length }),
                            preview.skipped,
                          )
                        }
                      >
                        {t('stores.wholeStore.showReasons')}
                      </button>
                    </li>
                  ) : null}
                  {preview.pendingUpdated ? (
                    <li>{t('stores.wholeStore.previewPending', { count: preview.pendingUpdated })}</li>
                  ) : null}
                  {preview.bundlesUpdated ? (
                    <li>{t('stores.wholeStore.previewBundles', { count: preview.bundlesUpdated })}</li>
                  ) : null}
                  <li>{t('stores.wholeStore.previewUndo')}</li>
                </ul>
              }
            />
            {preview.sample.length ? (
              <Table
                size="small"
                rowKey="id"
                pagination={false}
                dataSource={preview.sample}
                columns={[
                  { title: t('stores.wholeStore.colProduct'), dataIndex: 'name', ellipsis: true },
                  {
                    title: t('stores.wholeStore.colPrice'),
                    key: 'price',
                    render: (_, row) => priceCell(row.before, row.after),
                  },
                  {
                    title: t('stores.wholeStore.colOffer'),
                    key: 'offer',
                    render: (_, row) => priceCell(row.offerBefore, row.offerAfter),
                  },
                ]}
              />
            ) : null}
          </div>
        ) : (
          <Alert type="info" showIcon title={t('stores.wholeStore.priceNote')} />
        )}
      </div>
    </Modal>
  )
}
