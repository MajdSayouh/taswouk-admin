// View: the store's «رسم الاشتراك» (subscription fee) — who pays it and its percent.
// Shared by the store create and edit pages.
import { useTranslation } from 'react-i18next'
import { Input } from '../../components/ui/Input'
import { FEE_MODES, feeExample, parseContractPercentInput } from './contractPercent.js'

/** The example store price the preview prices (currency-free: it reads the same for USD and SYP stores). */
const EXAMPLE_STORE_PRICE = 1000

/**
 * Admin-only. The backend applies it to all of the store's products at once:
 * - `customer`: added to every price the customer sees; the merchant never sees it.
 * - `merchant`: customers pay the store's prices; it is deducted from what the merchant is owed.
 *
 * @param {{
 *   value: string
 *   feeMode: 'customer' | 'merchant'
 *   onChange: (ev: import('react').ChangeEvent<HTMLInputElement>) => void
 *   onFeeModeChange: (mode: 'customer' | 'merchant') => void
 * }} props
 */
export function StoreContractField({ value, feeMode, onChange, onFeeModeChange }) {
  const { t } = useTranslation('pages')
  const percent = parseContractPercentInput(value)
  const format = (amount) => amount.toLocaleString(undefined, { maximumFractionDigits: 2 })
  const example = percent != null ? feeExample(EXAMPLE_STORE_PRICE, percent, feeMode) : null

  return (
    <div className="md:col-span-2 rounded-lg border border-amber-200 bg-amber-50/70 p-4">
      <h3 className="text-sm font-semibold text-slate-900">{t('stores.fields.contractTitle')}</h3>
      <p className="mt-1 text-xs text-slate-600">{t('stores.fields.contractHint')}</p>

      <fieldset className="mt-3">
        <legend className="mb-2 text-sm font-medium text-slate-800">
          {t('stores.fields.feeModeLabel')}
        </legend>
        <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
          {FEE_MODES.map((mode) => {
            const checked = feeMode === mode
            return (
              <label
                key={mode}
                className={[
                  'flex cursor-pointer gap-3 rounded-lg border bg-white p-3 transition-colors',
                  checked ? 'border-[#FF7D29] ring-1 ring-[#FF7D29]/40' : 'border-slate-200 hover:border-slate-300',
                ].join(' ')}
              >
                <input
                  type="radio"
                  name="feeMode"
                  value={mode}
                  checked={checked}
                  onChange={() => onFeeModeChange(mode)}
                  className="mt-1 accent-[#FF7D29]"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-900">
                    {t(`stores.feeMode.${mode}`)}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-600">
                    {t(`stores.feeMode.${mode}Desc`)}
                  </span>
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 sm:items-start">
        <Input
          label={t('stores.fields.contractPercent')}
          name="contractPercent"
          type="number"
          inputMode="decimal"
          min="0"
          max="100"
          step="0.01"
          placeholder="0"
          value={value}
          onChange={onChange}
          error={percent == null ? t('stores.validation.contractPercent') : undefined}
        />
        {example ? (
          <div className="rounded-md border border-slate-200 bg-white p-3 text-sm">
            <p className="text-xs text-slate-500">
              {t('stores.fields.feeExampleTitle', { price: format(EXAMPLE_STORE_PRICE) })}
            </p>
            <dl className="mt-2 space-y-1">
              {[
                ['feeExampleCustomer', example.customer, 'text-slate-900'],
                ['feeExampleMerchant', example.merchant, 'text-blue-700'],
                ['feeExampleTaswouk', example.taswouk, 'text-amber-700'],
              ].map(([key, amount, color]) => (
                <div key={key} className="flex justify-between gap-3">
                  <dt className="text-slate-600">{t(`stores.fields.${key}`)}</dt>
                  <dd className={`font-semibold tabular-nums ${color}`}>{format(amount)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>
      <p className="mt-2 text-xs text-slate-500">{t('stores.fields.feeNewOrdersOnly')}</p>
    </div>
  )
}
