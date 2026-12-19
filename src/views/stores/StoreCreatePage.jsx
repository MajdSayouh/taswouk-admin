// View: create store — admin uses POST /api/stores/admin/create-with-logo; seller uses POST /api/stores/my/create.
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, Link, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Alert, Select, Spin, Switch } from 'antd'
import * as storeService from '../../services/storeService.js'
import { queryKeys } from '../../query/queryKeys.js'
import { useAuthStore, isAdminRole, isSellerRole } from '../../store/authStore.js'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Textarea } from '../../components/ui/Textarea.jsx'
import { LocationPickerMap } from '../../components/maps/LocationPickerMap.jsx'
import { useSellersViewModel } from '../../viewmodels/useSellersViewModel.js'
import { SYRIAN_GOVERNORATE_OPTIONS } from '../../constants/syrianGovernorates.js'
import { useFeatures } from '../../hooks/useFeatures.js'
import { StoreMallFields } from './StoreMallFields.jsx'
import { StoreContractField } from './StoreContractField.jsx'
import { parseContractPercentInput } from './contractPercent.js'
import { storeSection, typesWithOwnSection } from './storeSections.js'
import { parsePreparationRange } from './preparationRange.js'

const STORE_CURRENCY_OPTIONS = [
  { value: 'usd', i18nKey: 'stores.currency.usd' },
  { value: 'syp', i18nKey: 'stores.currency.syp' },
]

// `grocery` was removed from `StoreType` on the backend, which rejects it
// with a 400. `mall` is added only once the backend reports the mall
// cut-over (see `typeOptions`): before it a mall is still created and run
// from the malls pages, and the backend refuses a `mall` store on these
// paths -- offering it made a store that 400'd on every product.
//
// The form starts on the first: most new stores are local shops. It used to
// start on `global`, and three shops in Homs and Damascus were saved as global
// stores because nobody changed it (owner, 2026-12-19).
const STORE_TYPE_OPTIONS = ['syrian', 'global', 'restaurant', 'pharmacy']
const DEFAULT_STORE_TYPE = 'syrian'

/**
 * @param {{ firstName?: string; lastName?: string; email?: string; id: string }} s
 */
function formatSellerLabel(s) {
  const name = [s.firstName, s.lastName].filter(Boolean).join(' ').trim()
  if (name && s.email) return `${name} (${s.email})`
  if (name) return `${name} · #${s.id}`
  if (s.email) return `${s.email} · #${s.id}`
  return `#${s.id}`
}

function emptyForm(lockedType = null) {
  return {
    sellerId: '',
    name: '',
    description: '',
    phone: '',
    servicePhone: '',
    address: '',
    currency: 'syp',
    exchangeRate: '1',
    latitude: '',
    longitude: '',
    storeType: lockedType ?? DEFAULT_STORE_TYPE,
    startWorkingAt: '',
    endWorkingAt: '',
    preparationTime: '',
    preparationTimeMax: '',
    // Mall only -- see StoreMallFields.
    minimumOrder: '',
    contactEmail: '',
    priceMatch: false,
    // «رسم الاشتراك» -- admin only, empty = 0, paid by the customer unless chosen otherwise.
    contractPercent: '',
    feeMode: 'customer',
    // Explicit — the admin/seller create endpoints don't set this on their own, and the store
    // otherwise stays invisible on the public site/app until someone remembers a separate
    // "toggle active" step after creation.
    isActive: true,
  }
}

function parseExchangeRateInput(value) {
  const trimmed = String(value ?? '').trim()
  if (!trimmed) return null
  const rate = Number(trimmed)
  if (!Number.isInteger(rate)) return null
  return rate
}

function normalizeTime(value) {
  const trimmed = String(value ?? '').trim()
  return trimmed && trimmed.length === 5 ? `${trimmed}:00` : trimmed || null
}

export function StoreCreatePage({ section: sectionType = null }) {
  const { t } = useTranslation('pages')
  const section = storeSection(sectionType)
  const sectionMode = section.storeType != null
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams] = useSearchParams()
  const user = useAuthStore((s) => s.user)
  const [form, setForm] = useState(() => emptyForm(section.storeType))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [mapOpen, setMapOpen] = useState(false)
  const [logoFile, setLogoFile] = useState(/** @type {File | null} */ (null))
  const [lastUsdExchangeRate, setLastUsdExchangeRate] = useState('1')
  const { features } = useFeatures()
  const isAdmin = useMemo(() => (user ? isAdminRole(user.role) : false), [user])
  // An admin adds restaurants and pharmacies from their own pages; the stores
  // page no longer lists them, so it does not offer them either.
  const ownSectionTypes = sectionMode ? [] : typesWithOwnSection(isAdmin)
  const typeOptions = (
    features.mall_cutover ? [...STORE_TYPE_OPTIONS, 'mall'] : STORE_TYPE_OPTIONS
  ).filter((value) => !ownSectionTypes.includes(value))
  const storeType = section.storeType ?? form.storeType
  const isMall = storeType === 'mall'
  const isRestaurant = storeType === 'restaurant'

  const isSeller = useMemo(() => (user ? isSellerRole(user.role) : false), [user])
  const {
    sellers,
    loading: sellersLoading,
    error: sellersLoadError,
  } = useSellersViewModel({ fetchOnMount: isAdmin })
  const logoPreview = useMemo(() => (logoFile ? URL.createObjectURL(logoFile) : ''), [logoFile])

  const sellerSelectOptions = useMemo(() => {
    const rows = sellers.map((s) => ({
      value: String(s.id),
      label: formatSellerLabel(s),
    }))
    const sid = String(form.sellerId ?? '').trim()
    if (sid && !rows.some((r) => r.value === sid)) {
      rows.push({
        value: sid,
        label: String(t('stores.create.sellerPreset', { id: sid })),
      })
    }
    return rows.sort((a, b) => a.label.localeCompare(b.label))
  }, [sellers, form.sellerId, t])

  useEffect(() => {
    return () => {
      if (logoPreview) URL.revokeObjectURL(logoPreview)
    }
  }, [logoPreview])

  useEffect(() => {
    const q = searchParams.get('seller_id')
    if (q != null && String(q).trim() !== '') {
      setForm((prev) => ({ ...prev, sellerId: String(q).trim() }))
    }
  }, [searchParams])

  // `?store_type=` preselects the type (the seller create page sends a local
  // store here as `syrian`). Ignored on a section page, whose type is fixed, and
  // for any type this page does not offer.
  const presetType = sectionMode ? null : searchParams.get('store_type')
  useEffect(() => {
    if (presetType && STORE_TYPE_OPTIONS.includes(presetType) && !ownSectionTypes.includes(presetType)) {
      setForm((prev) => ({ ...prev, storeType: presetType }))
    }
    // ownSectionTypes is rebuilt every render; it only changes with isAdmin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetType, isAdmin])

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
    setError(null)

    const nameTrim = form.name.trim()
    if (!nameTrim || nameTrim.length < 2) {
      setError(t('stores.create.nameErr'))
      return
    }

    if (isAdmin) {
      const sid = Number(form.sellerId)
      if (!Number.isFinite(sid) || sid <= 0) {
        setError(t('stores.create.sellerErr'))
        return
      }
    }

    if (!isAdmin && !isSeller) {
      setError(t('stores.create.roleErr'))
      return
    }

    const desc = form.description.trim() || null
    const phone = form.phone.trim() || null
    const address = form.address.trim() || null
    const exchangeRate =
      form.currency === 'syp' ? 1 : parseExchangeRateInput(form.exchangeRate)
    const lat =
      form.latitude === '' || form.latitude == null ? null : Number(form.latitude)
    const lng =
      form.longitude === '' || form.longitude == null ? null : Number(form.longitude)

    if (form.currency === 'usd' && exchangeRate == null) {
      setError(t('stores.create.exchangeRateErr'))
      return
    }


    const hasStart = Boolean(form.startWorkingAt)
    const hasEnd = Boolean(form.endWorkingAt)
    if (hasStart !== hasEnd) {
      setError(t('stores.validation.workingHoursPair'))
      return
    }
    const preparation = parsePreparationRange(form.preparationTime, form.preparationTimeMax)
    if (preparation.error) {
      setError(t(preparation.error))
      return
    }
    const minimumOrder = form.minimumOrder === '' ? null : Number(form.minimumOrder)
    if (isMall && minimumOrder != null && (!Number.isInteger(minimumOrder) || minimumOrder < 0)) {
      setError(t('stores.validation.minimumOrder'))
      return
    }
    const contractPercent = parseContractPercentInput(form.contractPercent)
    if (isAdmin && contractPercent == null) {
      setError(t('stores.validation.contractPercent'))
      return
    }

    const restaurantFields = {
      store_type: storeType,
      start_working_at: normalizeTime(form.startWorkingAt),
      end_working_at: normalizeTime(form.endWorkingAt),
      preparation_time: preparation.min,
      preparation_time_max: preparation.max,
      currency: form.currency.toUpperCase(),
      ...(isRestaurant ? { service_phone: form.servicePhone.trim() || null } : {}),
      // Left out for every other type rather than sent empty: the backend
      // keeps them on any store, but only a mall acts on them.
      ...(isMall
        ? {
            minimum_order: minimumOrder,
            contact_email: form.contactEmail.trim() || null,
            price_match: form.priceMatch,
          }
        : {}),
    }

    setSubmitting(true)
    try {
      if (isAdmin) {
        await storeService.adminCreateStore({
          seller_id: Number(form.sellerId),
          name: nameTrim,
          description: desc,
          phone,
          address,
          // The picker writes a governorate into `address`; the backend keeps
          // it in its own field too, and that field is what orders stores.
          governorate: address || undefined,
          latitude: lat != null && !Number.isNaN(lat) ? lat : null,
          longitude: lng != null && !Number.isNaN(lng) ? lng : null,
          exchange_rate: exchangeRate,
          contract_percent: contractPercent,
          fee_mode: form.feeMode,
          ...restaurantFields,
          logo: logoFile || undefined,
          is_active: form.isActive,
        })
      } else {
        await storeService.sellerCreateStore({
          name: nameTrim,
          description: desc,
          phone,
          address,
          governorate: address || undefined,
          latitude: lat != null && !Number.isNaN(lat) ? lat : null,
          longitude: lng != null && !Number.isNaN(lng) ? lng : null,
          exchange_rate: exchangeRate,
          ...restaurantFields,
          logo: logoFile || undefined,
          is_active: form.isActive,
        })
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.stores.all() })
      navigate(section.path)
    } catch (err) {
      setError(err?.message ?? t('stores.create.createFailed'))
    } finally {
      setSubmitting(false)
    }
  }

  const latNum = form.latitude === '' ? null : Number(form.latitude)
  const lngNum = form.longitude === '' ? null : Number(form.longitude)
  const mapLat = latNum != null && !Number.isNaN(latNum) ? latNum : null
  const mapLng = lngNum != null && !Number.isNaN(lngNum) ? lngNum : null

  if (!user) {
    return (
      <div className="flex justify-center py-24">
        <Spin size="large" />
      </div>
    )
  }

  if (!isAdmin && !isSeller) {
    return (
      <div className="space-y-4">
        <Alert type="warning" title={t('stores.create.roleWarning')} showIcon />
        <Button as={Link} variant="ghost" to="/home">
          {t('stores.create.backDash')}
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {error ? <Alert type="error" title={error} showIcon /> : null}

      <Card title={t(`${section.i18n}.create.title`)}>
        <p className="text-sm text-slate-600 mb-4">
          {sectionMode
            ? t(`${section.i18n}.create.hint`)
            : isAdmin
              ? t('stores.create.adminHint')
              : t('stores.create.sellerHint')}
        </p>

        <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
          {isAdmin ? (
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="store-create-seller">
                {t('stores.create.sellerId')}
              </label>
              <Select
                id="store-create-seller"
                showSearch
                optionFilterProp="label"
                allowClear
                className="w-full"
                size="large"
                loading={sellersLoading}
                placeholder={
                  sellersLoading ? t('stores.create.loadingSellers') : t('stores.create.selectSellerPh')
                }
                value={form.sellerId ? String(form.sellerId) : undefined}
                onChange={(v) =>
                  setForm((prev) => ({ ...prev, sellerId: v != null ? String(v) : '' }))
                }
                options={sellerSelectOptions}
                notFoundContent={sellersLoading ? <Spin size="small" /> : undefined}
              />
              <p className="text-xs text-slate-500 mt-1">{t('stores.create.sellerIdDesc')}</p>
              {sellersLoadError ? (
                <p className="text-xs text-amber-600 mt-1">{sellersLoadError}</p>
              ) : null}
              {!sellersLoading && sellers.length === 0 && !form.sellerId ? (
                <p className="text-xs text-amber-600 mt-1">{t('stores.create.noSellers')}</p>
              ) : null}
            </div>
          ) : null}

          <Input
            label={t('stores.create.storeName')}
            name="name"
            value={form.name}
            onChange={handleChange}
            required
            minLength={2}
            className="md:col-span-2"
          />
          <Textarea
            label={t('stores.create.description')}
            name="description"
            value={form.description}
            onChange={handleChange}
            rows={4}
            className="md:col-span-2"
          />
          <Input
            label={t('stores.create.phone')}
            name="phone"
            type="tel"
            value={form.phone}
            onChange={handleChange}
          />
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
              {t('stores.create.address')}
            </label>
            <Select
              className="w-full"
              size="large"
              allowClear
              showSearch
              value={form.address || undefined}
              placeholder={t('stores.create.addressPlaceholder')}
              options={SYRIAN_GOVERNORATE_OPTIONS}
              onChange={(value) => setForm((prev) => ({ ...prev, address: value ?? '' }))}
            />
            <p className="mt-1 text-xs text-slate-500">{t('stores.create.addressDesc')}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              {t('stores.fields.storeType')}
            </label>
            <Select
              className="w-full"
              size="large"
              value={storeType}
              disabled={sectionMode}
              options={typeOptions.map((value) => ({
                value,
                label: t(`stores.types.${value}`),
              }))}
              onChange={(storeType) => setForm((prev) => ({ ...prev, storeType }))}
            />
          </div>
          {isAdmin ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('stores.create.currency')}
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
              <p className="text-xs text-slate-500 mt-1">{t('stores.create.currencyDesc')}</p>
            </div>
          ) : null}
          <Input
            label={t('stores.create.exchangeRate')}
            name="exchangeRate"
            type="number"
            step="1"
            min="0"
            value={form.currency === 'syp' ? '1' : form.exchangeRate}
            onChange={handleChange}
            description={
              form.currency === 'syp'
                ? t('stores.create.exchangeRateSypDesc')
                : t('stores.create.exchangeRateDesc')
            }
            disabled={form.currency === 'syp'}
            required={form.currency === 'usd'}
          />
          {isAdmin ? (
            <StoreContractField
              value={form.contractPercent}
              feeMode={form.feeMode}
              onChange={handleChange}
              onFeeModeChange={(feeMode) => setForm((prev) => ({ ...prev, feeMode }))}
            />
          ) : null}

          <div className="md:col-span-2 rounded-lg border border-slate-200 bg-slate-50/80 p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              {t('stores.fields.scheduleTitle')}
            </h3>
            <p className="mt-1 text-xs text-slate-500">{t('stores.fields.scheduleHint')}</p>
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
          <label className="md:col-span-2 flex flex-col gap-1 text-sm text-slate-900">
            <span className="font-medium">{t('stores.create.logo')}</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0] || null
                setLogoFile(file)
              }}
              className="h-9 rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-900"
            />
            <span className="text-xs text-slate-500">{t('stores.create.logoHint')}</span>
          </label>
          {logoPreview ? (
            <div className="md:col-span-2">
              <img
                src={logoPreview}
                alt={t('stores.edit.logoAlt')}
                className="h-24 w-24 rounded-lg border border-slate-200 object-cover"
              />
            </div>
          ) : null}

          <div className="md:col-span-2 grid gap-3 sm:grid-cols-2">
            <Input
              label={t('stores.create.lat')}
              name="latitude"
              type="number"
              step="any"
              value={form.latitude}
              onChange={handleChange}
            />
            <Input
              label={t('stores.create.lng')}
              name="longitude"
              type="number"
              step="any"
              value={form.longitude}
              onChange={handleChange}
            />
          </div>

          <div className="md:col-span-2 flex items-center gap-2.5">
            <Switch
              checked={form.isActive}
              onChange={(checked) => setForm((prev) => ({ ...prev, isActive: checked }))}
            />
            <span className="text-sm font-medium text-slate-800">{t('stores.create.active')}</span>
            <span className="text-xs text-slate-500">{t('stores.create.activeDesc')}</span>
          </div>

          <div className="md:col-span-2">
            <Button type="button" variant="secondary" onClick={() => setMapOpen((o) => !o)}>
              {mapOpen ? t('stores.create.hideMap') : t('stores.create.pickMap')}
            </Button>
            {mapOpen ? (
              <div className="mt-4">
                <LocationPickerMap latitude={mapLat} longitude={mapLng} onChange={setCoords} height={360} />
              </div>
            ) : null}
          </div>

          <div className="md:col-span-2 flex justify-end gap-3 pt-2 flex-wrap">
            <Button as={Link} variant="ghost" to={section.path}>
              {t('stores.create.cancel')}
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? t('stores.create.submitting')
                : t(`${section.i18n}.create.submit`)}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
