import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert, message } from 'antd'
import { PushpinOutlined } from '@ant-design/icons'
import * as storeService from '../../services/storeService.js'
import { queryKeys } from '../../query/queryKeys.js'
import { mapStoreFromApi } from '../../models/Store.js'
import {
  MAX_PIN_ORDER,
  isPastPinDate,
  parsePinOrderInput,
  pinStatus,
  todayIso,
} from '../../views/stores/storePin.js'
import { Card } from '../ui/Card'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'

/**
 * Where the store stands in the customer app, and the admin's pin to put it first
 * (a merchant's request). Saves on its own endpoint, apart from the store form.
 * Admin-only on the backend.
 *
 * @param {{ storeId: number | string, raw: Record<string, unknown> | undefined }} props
 *   raw — the store as GET /api/stores/{id} returned it
 */
export function StorePinCard({ storeId, raw }) {
  const store = mapStoreFromApi(raw)
  // Remounted on the saved pin, so the inputs start from what the server holds.
  return <PinForm key={`${store.pinOrder}|${store.pinnedUntil}`} storeId={storeId} store={store} />
}

function PinForm({ storeId, store }) {
  const { t } = useTranslation('pages')
  const queryClient = useQueryClient()
  const [order, setOrder] = useState(store.pinOrder == null ? '' : String(store.pinOrder))
  const [until, setUntil] = useState(store.pinnedUntil ?? '')
  const today = todayIso()

  const pinMutation = useMutation({
    mutationFn: ({ pinOrder, pinnedUntil }) =>
      storeService.setStorePin(storeId, pinOrder, pinnedUntil),
    onSuccess: (data, { pinOrder }) => {
      message.success(t(pinOrder == null ? 'stores.pin.removed' : 'stores.pin.saved'))
      queryClient.setQueryData(queryKeys.stores.detail(storeId), data)
      queryClient.invalidateQueries({ queryKey: queryKeys.stores.all() })
    },
  })

  const pinOrder = parsePinOrderInput(order)
  const orderError = order.trim() && pinOrder == null ? t('stores.pin.validationOrder') : undefined
  const untilError = isPastPinDate(until, today) ? t('stores.pin.validationUntil') : undefined
  const canSave = pinOrder != null && !untilError && !pinMutation.isPending
  const status = pinStatus(store)

  return (
    <Card title={t('stores.pin.title')}>
      <p className="max-w-3xl text-sm text-slate-700">{t('stores.pin.hint')}</p>
      <p
        className={[
          'mt-3 inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm',
          store.isPinned
            ? 'border-[#FF7D29]/40 bg-orange-50 text-slate-900'
            : 'border-slate-200 bg-slate-50 text-slate-600',
        ].join(' ')}
      >
        <PushpinOutlined className={store.isPinned ? 'text-[#FF7D29]' : 'text-slate-400'} />
        {t(status.key, status.params)}
      </p>

      <form
        className="mt-4 grid gap-4 sm:grid-cols-[10rem_12rem_auto] sm:items-start"
        onSubmit={(e) => {
          e.preventDefault()
          if (canSave) pinMutation.mutate({ pinOrder, pinnedUntil: until || null })
        }}
      >
        <Input
          label={t('stores.pin.orderLabel')}
          name="pinOrder"
          type="number"
          inputMode="numeric"
          min="1"
          max={String(MAX_PIN_ORDER)}
          step="1"
          placeholder="1"
          value={order}
          onChange={(e) => setOrder(e.target.value)}
          description={t('stores.pin.orderHint')}
          error={orderError}
        />
        <Input
          label={t('stores.pin.untilLabel')}
          name="pinnedUntil"
          type="date"
          min={today}
          value={until}
          onChange={(e) => setUntil(e.target.value)}
          description={t('stores.pin.untilHint')}
          error={untilError}
        />
        <div className="flex flex-wrap gap-2 sm:pt-6">
          <Button type="submit" disabled={!canSave}>
            {t(store.pinOrder == null ? 'stores.pin.save' : 'stores.pin.update')}
          </Button>
          {store.pinOrder != null ? (
            <Button
              type="button"
              variant="ghost"
              disabled={pinMutation.isPending}
              onClick={() => pinMutation.mutate({ pinOrder: null, pinnedUntil: null })}
            >
              {t('stores.pin.unpin')}
            </Button>
          ) : null}
        </div>
      </form>

      {pinMutation.isError ? (
        <Alert
          className="mt-3"
          type="error"
          showIcon
          title={pinMutation.error?.message ?? t('stores.pin.error')}
        />
      ) : null}
    </Card>
  )
}
