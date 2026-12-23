// The platform's dollar rate. It prices every USD store without its own rate, so the page starts from
// the saved one and confirms the change: it used to open on «ليرة» with 1, and a plain «حفظ» made a
// dollar cost one lira.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, InputNumber, Modal, message } from 'antd'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { parseExchangeRate } from '../../utils/storeCurrency.js'
import { useExchangeRateSettingsViewModel } from '../../viewmodels/useExchangeRateSettingsViewModel.js'

const formatRate = (rate) => rate.toLocaleString('en-US')

export function ExchangeRateSettingsPage() {
  const { t } = useTranslation('pages')
  const { currentRate, loading, error, refetch, updateMutation } = useExchangeRateSettingsViewModel()
  // undefined = not touched, so the box follows the saved rate; null = emptied.
  const [typed, setTyped] = useState(/** @type {number | null | undefined} */ (undefined))
  const rate = parseExchangeRate(typed === undefined ? currentRate : typed)

  function handleSubmit(ev) {
    ev.preventDefault()
    if (rate == null) {
      message.error(t('exchangeRate.exchangeRateInvalid'))
      return
    }
    Modal.confirm({
      title: t('exchangeRate.confirmTitle'),
      content: t('exchangeRate.confirmBody', { from: formatRate(currentRate), to: formatRate(rate) }),
      okText: t('shared.save'),
      cancelText: t('shared.cancel'),
      onOk: async () => {
        try {
          await updateMutation.mutateAsync({ exchange_rate: rate })
          setTyped(undefined)
          message.success(t('exchangeRate.saved'))
        } catch (err) {
          message.error(err?.message ?? t('exchangeRate.saveFailed'))
        }
      },
    })
  }

  return (
    <div className="space-y-6">
      {error ? (
        <Alert
          type="error"
          showIcon
          title={t('exchangeRate.loadFailed')}
          description={error}
          action={
            <Button type="button" variant="ghost" onClick={() => refetch()}>
              {t('shared.retry')}
            </Button>
          }
        />
      ) : null}
      <Card title={t('exchangeRate.title')}>
        <p className="text-sm text-slate-600 mb-6 max-w-xl">{t('exchangeRate.intro')}</p>
        <form onSubmit={handleSubmit} className="max-w-md space-y-4">
          <label className="block text-sm font-medium text-slate-700">
            {t('exchangeRate.fieldRate')}
            <InputNumber
              className="!mt-1 !w-full"
              min={0.01}
              precision={2}
              disabled={currentRate == null || updateMutation.isPending}
              value={typed === undefined ? currentRate : typed}
              onChange={setTyped}
            />
          </label>
          <Button
            type="submit"
            loading={loading || updateMutation.isPending}
            disabled={currentRate == null || rate === currentRate}
          >
            {t('shared.save')}
          </Button>
        </form>
      </Card>
    </div>
  )
}
