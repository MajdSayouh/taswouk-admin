import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, InputNumber, Modal, Spin, Table, Typography, message } from 'antd'
import * as storeService from '../../services/storeService.js'
import { queryKeys } from '../../query/queryKeys.js'
import { parseExchangeRate } from '../../utils/storeCurrency.js'
import { formatStorePrice } from '../../utils/storePricing.js'

/**
 * Changes the store's currency by converting every price of it, after showing what the server says
 * that would do (a dry run: nothing written). What is confirmed is the rate that was shown.
 * The caller remounts it per opening (a `key`), which clears it.
 *
 * @param {{
 *   storeId: number | string, storeName: string, from: string, to: string, isAdmin: boolean,
 *   onClose: () => void,
 *   onConverted: (result: ReturnType<typeof import('../../utils/storeCurrency.js').normalizeCurrencyConversion>) => void,
 * }} props — `from`/`to`: «usd» or «syp»
 */
export function StoreCurrencyModal({ storeId, storeName, from, to, isAdmin, onClose, onConverted }) {
  const { t } = useTranslation('pages')
  const queryClient = useQueryClient()
  const [typedRate, setTypedRate] = useState(/** @type {number | null} */ (null))
  // null: the rate the server picks (the store's own, else the platform's).
  const [rate, setRate] = useState(/** @type {number | null} */ (null))
  const nextRate = parseExchangeRate(typedRate)
  const rateChanged = nextRate !== rate

  const previewQuery = useQuery({
    queryKey: ['storeCurrencyPreview', String(storeId), from, to, rate],
    queryFn: () => storeService.convertStoreCurrency(storeId, { from, to, exchangeRate: rate, dryRun: true }),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  })
  const preview = previewQuery.data

  const convertMutation = useMutation({
    mutationFn: () => storeService.convertStoreCurrency(storeId, { from, to, exchangeRate: preview.exchangeRate }),
    onSuccess: (result) => {
      message.success(t('stores.convertCurrency.done', { count: result.products }))
      onConverted(result)
    },
    // Also after an error: the answer may be lost with the prices already converted (then the server
    // refuses a second time, and the page must show the currency it has now).
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.stores.all() })
      queryClient.invalidateQueries({ queryKey: queryKeys.products.root })
    },
  })
  const busy = convertMutation.isPending
  const names = { from: t(`stores.currency.${from}`), to: t(`stores.currency.${to}`) }
  const error = convertMutation.error ?? previewQuery.error

  return (
    <Modal
      open
      width={640}
      title={t('stores.convertCurrency.title', { store: storeName })}
      onCancel={() => !busy && onClose()}
      maskClosable={false}
      footer={[
        <Button key="cancel" disabled={busy} onClick={onClose}>
          {t('shared.cancel')}
        </Button>,
        <Button
          key="convert"
          type="primary"
          danger
          loading={busy}
          disabled={!preview || previewQuery.isFetching || rateChanged}
          onClick={() => convertMutation.mutate()}
        >
          {t('stores.convertCurrency.confirm', { to: names.to })}
        </Button>,
      ]}
    >
      <div className="flex flex-col gap-4">
        <Typography.Text>{t('stores.convertCurrency.intro', names)}</Typography.Text>
        {isAdmin ? (
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-48 flex-1">
              <Typography.Text strong>{t('stores.convertCurrency.rate')}</Typography.Text>
              <InputNumber
                className="mt-1 !w-full"
                min={0.01}
                precision={2}
                value={typedRate}
                placeholder={preview ? String(preview.exchangeRate) : undefined}
                disabled={busy}
                onChange={setTypedRate}
              />
            </div>
            <Button disabled={busy || !rateChanged} onClick={() => setRate(nextRate)}>
              {t('stores.convertCurrency.recalculate')}
            </Button>
          </div>
        ) : null}
        {error ? <Alert type="error" showIcon title={error.message ?? t('stores.convertCurrency.failed')} /> : null}
        <Spin spinning={previewQuery.isFetching}>
          {preview ? (
            <div className="flex flex-col gap-3">
              <Alert
                type="warning"
                showIcon
                title={t('stores.convertCurrency.summary', {
                  products: preview.products,
                  variants: preview.variants,
                  rate: preview.exchangeRate.toLocaleString('en-US'),
                })}
                description={
                  <ul className="list-disc space-y-1 ps-5 text-xs">
                    {preview.bundles > 0 ? (
                      <li>{t('stores.convertCurrency.bundles', { count: preview.bundles })}</li>
                    ) : null}
                    {preview.offersCleared > 0 ? (
                      <li>{t('stores.convertCurrency.offersCleared', { count: preview.offersCleared })}</li>
                    ) : null}
                    {to === 'usd' ? <li>{t('stores.convertCurrency.ratePinned')}</li> : null}
                    <li>{t('stores.convertCurrency.noUndo')}</li>
                  </ul>
                }
              />
              {preview.sample.length > 0 ? (
                <Table
                  size="small"
                  pagination={false}
                  dataSource={preview.sample}
                  columns={[
                    { title: t('stores.wholeStore.colProduct'), dataIndex: 'name', ellipsis: true },
                    {
                      title: t('stores.convertCurrency.before'),
                      dataIndex: 'before',
                      render: (value) => formatStorePrice(value, preview.from),
                    },
                    {
                      title: t('stores.convertCurrency.after'),
                      dataIndex: 'after',
                      render: (value) => <strong>{formatStorePrice(value, preview.to)}</strong>,
                    },
                  ]}
                />
              ) : null}
            </div>
          ) : (
            <div className="h-16" />
          )}
        </Spin>
      </div>
    </Modal>
  )
}
