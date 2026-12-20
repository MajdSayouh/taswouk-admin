// View: edit store — general fields use PUT /api/stores/{id}; the custom exchange rate and the
// subscription fee («رسم الاشتراك») use their dedicated admin endpoints.
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { Alert, Spin, Switch, message, Select } from 'antd'
import * as storeService from '../../services/storeService.js'
import { queryKeys } from '../../query/queryKeys.js'
import { useStoresViewModel } from '../../viewmodels/useStoresViewModel.js'
import { resolvePublicMediaUrl } from '../../utils/mediaUrl.js'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Textarea } from '../../components/ui/Textarea.jsx'
import { LocationPickerMap } from '../../components/maps/LocationPickerMap.jsx'
import { PriceSheetActions } from '../../components/prices/PriceSheetActions.jsx'
import { DeleteStoreProductsCard } from '../../components/stores/DeleteStoreProductsCard.jsx'
import { StoreBannerCard } from '../../components/stores/StoreBannerCard.jsx'
import { StorePinCard } from '../../components/stores/StorePinCard.jsx'
import { StorePricingCard } from '../../components/stores/StorePricingCard.jsx'
import { parseProductCount } from '../../utils/storeProductCounts.js'
import { storeProductPaths } from '../../constants/services.js'
import { DashboardAddLinkButton } from '../../components/tables/DashboardAddButton.jsx'
import { isAdminRole, useAuthStore } from '../../store/authStore.js'
import {
  SYRIAN_GOVERNORATE_OPTIONS,
  SYRIAN_GOVERNORATES,
} from '../../constants/syrianGovernorates.js'
import { useFeatures } from '../../hooks/useFeatures.js'
import { StoreMallFields } from './StoreMallFields.jsx'
import { StoreContractField } from './StoreContractField.jsx'
import { normalizeFeeMode, parseContractPercentInput } from './contractPercent.js'
import { storeSection } from './storeSections.js'
import { parsePreparationRange } from './preparationRange.js'

const STORE_CURRENCY_OPTIONS = [
  { value: 'usd', i18nKey: 'stores.currency.usd' },
  { value: 'syp', i18nKey: 'stores.currency.syp' },
]

// `grocery` was removed from `StoreType` on the backend, which rejects it
// with a 400. `mall` is listed only for a store that already is one, or
// once the backend reports the mall cut-over (see `typeOptions`): before it
// the backend refuses to switch a store to it, since a mall is still run
// from the malls pages.
const STORE_TYPE_OPTIONS = ['global', 'syrian', 'restaurant', 'pharmacy']

function toTimeInput(value) {
  return value ? String(value).slice(0, 5) : ''
}

function normalizeTime(value) {
  const trimmed = String(value ?? '').trim()
  return trimmed && trimmed.length === 5 ? `${trimmed}:00` : trimmed || null
}

function parseExchangeRateInput(value) {
  const trimmed = String(value ?? '').trim()
  if (!trimmed) return null
  const rate = Number(trimmed)
  if (!Number.isFinite(rate) || rate <= 0 || rate >= 10_000_000_000) return null
  return rate
}

export function StoreEditPage({ section: sectionType = null }) {
  const { t } = useTranslation('pages')
  const section = storeSection(sectionType)
  const { id } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const isAdmin = Boolean(user && isAdminRole(user.role))
  const [mapOpen, setMapOpen] = useState(false)
  const { setStoreActiveMutation, setStoreBrandMutation } = useStoresViewModel({ fetchOnMount: false })
  const [isActive, setIsActive] = useState(false)
  const [isBrand, setIsBrand] = useState(false)

  const storeQuery = useQuery({
    queryKey: queryKeys.stores.detail(id),
    queryFn: () => storeService.getStore(id),
    enabled: id != null && id !== '',
  })

  const [form, setForm] = useState({
    name: '',
    phone: '',
    servicePhone: '',
    address: '',
    description: '',
    currency: 'syp',
    exchangeRate: '1',
    latitude: '',
    longitude: '',
    storeType: 'global',
    startWorkingAt: '',
    endWorkingAt: '',
    preparationTime: '',
    preparationTimeMax: '',
    minimumOrder: '',
    contactEmail: '',
    priceMatch: false,
    contractPercent: '',
    feeMode: 'customer',
  })
  const [logoFile, setLogoFile] = useState(/** @type {File | null} */ (null))
  const [existingLogo, setExistingLogo] = useState('')
  const [submitError, setSubmitError] = useState(null)
  const [lastUsdExchangeRate, setLastUsdExchangeRate] = useState('1')
  const [useSystemExchangeRate, setUseSystemExchangeRate] = useState(false)

  const raw = storeQuery.data
  const productsCount = parseProductCount(raw?.all_products_count)
  // Its products on its section's tab, and «+ إضافة منتج» locked on it (owner, 2026-12-17). From the
  // saved type, not the form's: the add page reads the store's section from the stores list.
  const productPaths = storeProductPaths({ storeType: raw?.store_type ?? null, storeId: id })
  const { features } = useFeatures()
  // A store that is already a mall shows its type rather than a blank.
  const typeOptions =
    features.mall_cutover || raw?.store_type === 'mall'
      ? [...STORE_TYPE_OPTIONS, 'mall']
      : STORE_TYPE_OPTIONS
  const isMall = form.storeType === 'mall'
  const isRestaurant = form.storeType === 'restaurant'

  useEffect(() => {
    if (!raw) return
    const nextRate =
      raw?.exchange_rate != null
        ? String(raw.exchange_rate)
        : raw?.exchangeRate != null
          ? String(raw.exchangeRate)
          : ''
    const rawCurrency = String(raw?.currency ?? 'SYP').toLowerCase()
    const nextCurrency = rawCurrency === 'usd' ? 'usd' : 'syp'
    setForm({
      name: raw?.name ?? '',
      phone: raw?.phone ?? '',
      servicePhone: raw?.service_phone ?? '',
      address: raw?.address ?? '',
      description: raw?.description ?? '',
      currency: nextCurrency,
      exchangeRate: nextRate,
      latitude: raw?.latitude != null ? String(raw.latitude) : '',
      longitude: raw?.longitude != null ? String(raw.longitude) : '',
      storeType: raw?.store_type ?? 'global',
      startWorkingAt: toTimeInput(raw?.start_working_at),
      endWorkingAt: toTimeInput(raw?.end_working_at),
      preparationTime:
        raw?.preparation_time == null ? '' : String(raw.preparation_time),
      preparationTimeMax:
        raw?.preparation_time_max == null ? '' : String(raw.preparation_time_max),
      minimumOrder: raw?.minimum_order == null ? '' : String(raw.minimum_order),
      contactEmail: raw?.contact_email ?? '',
      priceMatch: Boolean(raw?.price_match),
      contractPercent: raw?.contract_percent == null ? '' : String(raw.contract_percent),
      feeMode: normalizeFeeMode(raw?.fee_mode),
    })
    if (nextRate) setLastUsdExchangeRate(nextRate)
    setUseSystemExchangeRate(nextCurrency === 'usd' && raw?.exchange_rate == null)
    setExistingLogo(raw?.logo ? resolvePublicMediaUrl(raw.logo) : '')
    setIsActive(Boolean(raw.is_active))
    setIsBrand(Boolean(raw.is_brand))
  }, [raw])

  const newLogoPreview = useMemo(() => (logoFile ? URL.createObjectURL(logoFile) : ''), [logoFile])
  useEffect(() => {
    return () => {
      if (newLogoPreview) URL.revokeObjectURL(newLogoPreview)
    }
  }, [newLogoPreview])

  const updateMutation = useMutation({
    mutationFn: async ({ fields, exchangeRate, contractPercent, feeMode, logo, storeType }) => {
      await storeService.updateStore(id, fields)
      await storeService.updateStoreExchangeRate(id, exchangeRate)
      // Admin only (the endpoint refuses sellers), and only when it changed.
      if (
        isAdmin &&
        (contractPercent !== Number(raw?.contract_percent ?? 0) ||
          feeMode !== normalizeFeeMode(raw?.fee_mode))
      ) {
        await storeService.updateStoreContractPercent(id, contractPercent, feeMode)
      }
      if (isAdmin && storeType !== (raw?.store_type ?? 'global')) {
        await storeService.setStoreType(id, storeType)
      }
      if (logo) {
        await storeService.patchStoreLogo(id, logo)
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.stores.all() })
      if (id != null) queryClient.invalidateQueries({ queryKey: queryKeys.stores.detail(id) })
      navigate(section.path)
    },
  })

  function handleChange(ev) {
    const { name, value } = ev.target
    if (name === 'exchangeRate') setLastUsdExchangeRate(value)
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  function handleCurrencyChange(nextCurrency) {
    setForm((prev) => ({
      ...prev,
      currency: nextCurrency,
      exchangeRate:
        nextCurrency === 'syp'
          ? '1'
          : prev.exchangeRate === '1'
            ? lastUsdExchangeRate || '1'
            : prev.exchangeRate,
    }))
  }

  function setCoords(lat, lng) {
    setForm((prev) => ({
      ...prev,
      latitude: String(lat),
      longitude: String(lng),
    }))
  }

  async function handleSubmit(ev) {
    ev.preventDefault()
    setSubmitError(null)
    const exchangeRate =
      form.currency === 'syp' || useSystemExchangeRate
        ? null
        : parseExchangeRateInput(form.exchangeRate)
    if (form.currency === 'usd' && !useSystemExchangeRate && exchangeRate == null) {
      setSubmitError(t('stores.edit.exchangeRateErr'))
      return
    }
    const hasStart = Boolean(form.startWorkingAt)
    const hasEnd = Boolean(form.endWorkingAt)
    if (hasStart !== hasEnd) {
      setSubmitError(t('stores.validation.workingHoursPair'))
      return
    }
    const preparation = parsePreparationRange(form.preparationTime, form.preparationTimeMax)
    if (preparation.error) {
      setSubmitError(t(preparation.error))
      return
    }
    // Empty means 0 here, not "leave alone": `minimum_order` is NOT NULL on
    // the backend, and clearing the field should lift the minimum.
    const minimumOrder = form.minimumOrder === '' ? 0 : Number(form.minimumOrder)
    if (isMall && (!Number.isInteger(minimumOrder) || minimumOrder < 0)) {
      setSubmitError(t('stores.validation.minimumOrder'))
      return
    }
    const contractPercent = parseContractPercentInput(form.contractPercent)
    if (isAdmin && contractPercent == null) {
      setSubmitError(t('stores.validation.contractPercent'))
      return
    }
    const latNum = form.latitude === '' ? null : Number(form.latitude)
    const lngNum = form.longitude === '' ? null : Number(form.longitude)
    updateMutation.mutate({
      fields: {
        name: form.name.trim() || null,
        phone: form.phone.trim() || null,
        // "" clears it; left out for other types, which keeps what is stored.
        ...(isRestaurant ? { service_phone: form.servicePhone.trim() } : {}),
        address: form.address.trim() || null,
        // The picker is a governorate picker, but on edit the backend only
        // fills an *empty* governorate from `address` -- so changing Homs to
        // Aleppo here moved the address and left the store ordered as Homs.
        // Sent only when it is one of the list: older stores hold a street in
        // `address`, which the backend rightly refuses as a governorate.
        ...(SYRIAN_GOVERNORATES.includes(form.address.trim())
          ? { governorate: form.address.trim() }
          : {}),
        description: form.description.trim() || null,
        currency: form.currency.toUpperCase(),
        latitude: latNum != null && !Number.isNaN(latNum) ? latNum : null,
        longitude: lngNum != null && !Number.isNaN(lngNum) ? lngNum : null,
        start_working_at: normalizeTime(form.startWorkingAt),
        end_working_at: normalizeTime(form.endWorkingAt),
        preparation_time: preparation.min,
        preparation_time_max: preparation.max,
        // Only while the type is mall; otherwise left out, which the backend
        // reads as "leave alone" (`None` = not sent for these three).
        ...(isMall
          ? {
              minimum_order: minimumOrder,
              // "" clears the address; null would leave the old one.
              contact_email: form.contactEmail.trim(),
              price_match: form.priceMatch,
            }
          : {}),
      },
      exchangeRate,
      contractPercent,
      feeMode: form.feeMode,
      logo: logoFile,
      storeType: form.storeType,
    })
  }

  const latNum = form.latitude === '' ? null : Number(form.latitude)
  const lngNum = form.longitude === '' ? null : Number(form.longitude)
  const mapLat = latNum != null && !Number.isNaN(latNum) ? latNum : null
  const mapLng = lngNum != null && !Number.isNaN(lngNum) ? lngNum : null

  if (storeQuery.isLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spin size="large" />
      </div>
    )
  }

  const loadError = storeQuery.error?.message ?? null
  if (loadError || storeQuery.isError) {
    return (
      <div className="space-y-4">
        <Alert type="error" title={loadError || t('stores.edit.loadErr')} showIcon />
        <Button as={Link} variant="ghost" to={section.path}>
          {t(section.backKey)}
        </Button>
      </div>
    )
  }

  const error = submitError ?? updateMutation.error?.message ?? null
  const submitting = updateMutation.isPending

  const activePending =
    setStoreActiveMutation.isPending &&
    setStoreActiveMutation.variables != null &&
    String(setStoreActiveMutation.variables.storeId) === String(id)
  const brandPending =
    setStoreBrandMutation.isPending &&
    setStoreBrandMutation.variables != null &&
    String(setStoreBrandMutation.variables.storeId) === String(id)

  return (
    <div className="space-y-6">
      {error ? <Alert type="error" title={error} showIcon /> : null}

      <Card
        title={t(`${section.i18n}.edit.title`, { id })}
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {productsCount != null ? (
              <Link
                to={productPaths.list}
                title={t('stores.edit.productsCountHint')}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium tabular-nums text-slate-700 transition-colors hover:border-[#FF7D29] hover:text-[#FF7D29]"
              >
                {t('stores.edit.productsCount', { count: productsCount.toLocaleString() })}
              </Link>
            ) : null}
            <DashboardAddLinkButton to={productPaths.create}>{t('stores.edit.addProduct')}</DashboardAddLinkButton>
          </div>
        }
      >
        <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2 flex flex-wrap gap-6 rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-3">
            <label className="inline-flex items-center gap-3 cursor-pointer select-none">
              <span className="text-sm font-medium text-slate-800">{t('stores.edit.storeActive')}</span>
              <Switch
                checked={isActive}
                loading={activePending}
                disabled={activePending}
                onChange={async (next) => {
                  const prev = isActive
                  setIsActive(next)
                  try {
                    await setStoreActiveMutation.mutateAsync({ storeId: id, isActive: next })
                  } catch (err) {
                    setIsActive(prev)
                    message.error(err?.message ?? t('stores.edit.activeErr'))
                  }
                }}
              />
            </label>
            <label className="inline-flex items-center gap-3 cursor-pointer select-none">
              <span className="text-sm font-medium text-slate-800">{t('stores.edit.brandStore')}</span>
              <Switch
                checked={isBrand}
                loading={brandPending}
                disabled={brandPending}
                onChange={async (next) => {
                  const prev = isBrand
                  setIsBrand(next)
                  try {
                    await setStoreBrandMutation.mutateAsync({ storeId: id, isBrand: next })
                  } catch (err) {
                    setIsBrand(prev)
                    message.error(err?.message ?? t('stores.edit.brandErr'))
                  }
                }}
              />
            </label>
          </div>
          <Input
            label={t('stores.edit.storeName')}
            name="name"
            value={form.name}
            onChange={handleChange}
            className="md:col-span-2"
          />
          <Input label={t('stores.edit.phone')} name="phone" value={form.phone} onChange={handleChange} />
          {isRestaurant ? (
            <Input
              label={t('stores.fields.servicePhone')}
              name="servicePhone"
              type="tel"
              maxLength={20}
              value={form.servicePhone}
              onChange={handleChange}
              description={t('stores.fields.servicePhoneDesc')}
            />
          ) : null}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              {t('stores.edit.addressGov')}
            </label>
            <Select
              className="w-full"
              size="large"
              allowClear
              showSearch
              value={form.address || undefined}
              placeholder={t('stores.edit.addressPlaceholder')}
              options={SYRIAN_GOVERNORATE_OPTIONS}
              onChange={(value) => setForm((prev) => ({ ...prev, address: value ?? '' }))}
            />
          </div>
          {isAdmin ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('stores.fields.storeType')}
              </label>
              <Select
                className="w-full"
                size="large"
                value={form.storeType}
                options={typeOptions.map((value) => ({
                  value,
                  label: t(`stores.types.${value}`),
                }))}
                onChange={(storeType) => setForm((prev) => ({ ...prev, storeType }))}
              />
              <p className="mt-1 text-xs text-slate-500">{t('stores.fields.storeTypeAdminHint')}</p>
            </div>
          ) : null}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              {t('stores.edit.currency')}
            </label>
            <Select
              className="w-full"
              size="large"
              value={form.currency}
              options={STORE_CURRENCY_OPTIONS.map((option) => ({
                value: option.value,
                label: t(option.i18nKey),
              }))}
              onChange={handleCurrencyChange}
            />
            <p className="text-xs text-slate-500 mt-1">{t('stores.edit.currencyDesc')}</p>
          </div>
          <Input
            label={t('stores.edit.exchangeRate')}
            name="exchangeRate"
            type="number"
            step="0.01"
            min="0.01"
            max="9999999999.99"
            value={form.currency === 'syp' ? '' : form.exchangeRate}
            onChange={handleChange}
            description={
              form.currency === 'syp'
                ? t('stores.edit.exchangeRateSypDesc')
                : useSystemExchangeRate
                  ? t('stores.edit.exchangeRateSystemDesc')
                  : t('stores.edit.exchangeRateDesc')
            }
            disabled={form.currency === 'syp' || useSystemExchangeRate}
            required={form.currency === 'usd' && !useSystemExchangeRate}
          />
          {form.currency === 'usd' ? (
            <label className="inline-flex items-center gap-3 self-center cursor-pointer select-none">
              <Switch
                checked={useSystemExchangeRate}
                onChange={setUseSystemExchangeRate}
              />
              <span className="text-sm text-slate-700">
                {t('stores.edit.useSystemExchangeRate')}
              </span>
            </label>
          ) : null}
          {isAdmin ? (
            <StoreContractField
              value={form.contractPercent}
              feeMode={form.feeMode}
              onChange={handleChange}
              onFeeModeChange={(feeMode) => setForm((prev) => ({ ...prev, feeMode }))}
            />
          ) : null}
          <div className="md:col-span-2 rounded-lg border border-slate-200 bg-slate-50/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {t('stores.fields.scheduleTitle')}
                </h3>
                <p className="mt-1 text-xs text-slate-500">{t('stores.fields.scheduleHint')}</p>
              </div>
              {raw?.is_open_now != null ? (
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                    raw.is_open_now
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {t(raw.is_open_now ? 'restaurants.list.open' : 'restaurants.list.closed')}
                </span>
              ) : null}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label={t('stores.fields.startWorkingAt')}
                name="startWorkingAt"
                type="time"
                value={form.startWorkingAt}
                onChange={handleChange}
              />
              <Input
                label={t('stores.fields.endWorkingAt')}
                name="endWorkingAt"
                type="time"
                value={form.endWorkingAt}
                onChange={handleChange}
              />
              <Input
                label={t('stores.fields.preparationTime')}
                name="preparationTime"
                type="number"
                min="0"
                max="1440"
                step="1"
                value={form.preparationTime}
                onChange={handleChange}
                description={t('stores.fields.minutes')}
              />
              <Input
                label={t('stores.fields.preparationTimeMax')}
                name="preparationTimeMax"
                type="number"
                min="0"
                max="1440"
                step="1"
                value={form.preparationTimeMax}
                onChange={handleChange}
                description={t('stores.fields.preparationTimeMaxHint')}
              />
            </div>
          </div>
          {isMall ? (
            <StoreMallFields
              form={form}
              onChange={handleChange}
              onPriceMatchChange={(checked) => setForm((prev) => ({ ...prev, priceMatch: checked }))}
            />
          ) : null}
          <Textarea
            label={t('stores.edit.description')}
            name="description"
            value={form.description}
            onChange={handleChange}
            rows={4}
            className="md:col-span-2"
          />

          <label className="md:col-span-2 flex flex-col gap-1 text-sm text-slate-900">
            <span className="font-medium">{t('stores.edit.logo')}</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0] || null
                setLogoFile(file)
              }}
              className="h-9 rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-900"
            />
            <span className="text-xs text-slate-500">{t('stores.edit.logoHint')}</span>
          </label>
          {newLogoPreview || existingLogo ? (
            <div className="md:col-span-2 flex items-center gap-3">
              {newLogoPreview ? (
                <img
                  src={newLogoPreview}
                  alt={t('stores.edit.logoAlt')}
                  className="h-24 w-24 rounded-lg border border-slate-200 object-cover"
                />
              ) : (
                <Link
                  to={productPaths.list}
                  title={t('stores.list.openProducts', { name: raw?.name ?? '' })}
                >
                  <img
                    src={existingLogo}
                    alt={t('stores.edit.logoAlt')}
                    className="h-24 w-24 rounded-lg border border-slate-200 object-cover transition-colors hover:border-[#FF7D29]"
                  />
                </Link>
              )}
              {newLogoPreview ? (
                <span className="text-xs text-slate-500">{t('stores.edit.newPreview')}</span>
              ) : null}
            </div>
          ) : null}

          <div className="md:col-span-2 grid gap-3 sm:grid-cols-2">
            <Input
              label={t('stores.edit.lat')}
              name="latitude"
              type="number"
              step="any"
              value={form.latitude}
              onChange={handleChange}
            />
            <Input
              label={t('stores.edit.lng')}
              name="longitude"
              type="number"
              step="any"
              value={form.longitude}
              onChange={handleChange}
            />
          </div>

          <div className="md:col-span-2">
            <Button type="button" variant="secondary" onClick={() => setMapOpen((o) => !o)}>
              {mapOpen ? t('stores.edit.mapHide') : t('stores.edit.mapOpen')}
            </Button>
            {mapOpen ? (
              <div className="mt-4">
                <LocationPickerMap latitude={mapLat} longitude={mapLng} onChange={setCoords} height={360} />
              </div>
            ) : null}
          </div>

          <div className="md:col-span-2 flex justify-end gap-3 pt-2">
            <Button as={Link} variant="ghost" to={section.path}>
              {t('stores.edit.cancel')}
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? t('stores.edit.saving') : t('stores.edit.submit')}
            </Button>
          </div>
        </form>
      </Card>

      {/* Missing from the answer only while the server is older than the banner. */}
      {raw?.banner_image !== undefined ? (
        <StoreBannerCard key={`banner-${id}`} storeId={id} savedImage={raw.banner_image} />
      ) : null}

      {/* The offer is the admin's or the store's seller's; the price change is the admin's. */}
      {raw ? (
        <StorePricingCard
          storeId={id}
          storeName={raw?.name ?? ''}
          currency={raw?.currency ?? 'SYP'}
          isAdmin={isAdmin}
          feeExempt={raw?.fee_exempt === true}
          contractPercent={Number(raw?.contract_percent ?? 0) || 0}
        />
      ) : null}

      {isAdmin ? <StorePinCard storeId={id} raw={raw} /> : null}

      {/* Admin-only on the backend; works for every store type, not just malls. */}
      {isAdmin ? (
        <Card
          title={t('stores.prices.title')}
          actions={
            <PriceSheetActions
              exportPrices={() => storeService.exportStorePrices(id)}
              importPrices={(file) => storeService.importStorePrices(id, file)}
              fixCategories={(file, fix) => storeService.importStorePrices(id, file, fix)}
              countProducts={() => storeService.getStoreProductsCount(id)}
              fallbackFilename={`store_${id}_prices.xlsx`}
              onImported={() => queryClient.invalidateQueries({ queryKey: queryKeys.products.root })}
            />
          }
        >
          <p className="text-xs text-slate-500">{t('stores.prices.hint')}</p>
        </Card>
      ) : null}

      {isAdmin ? <DeleteStoreProductsCard storeId={id} storeName={raw?.name ?? ''} /> : null}
    </div>
  )
}
