// Admin: POST /api/accounts/admin/users/seller — creates seller account (CreateSellerSchema),
// then sends the admin on to the create page for the store type picked here.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { Alert, message } from 'antd'
import { useSellersViewModel } from '../../viewmodels/useSellersViewModel.js'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'

/**
 * Store kinds offered when creating a seller, and where each one is created.
 * A local store is a `syrian` store on the general stores page; restaurants and
 * pharmacies have pages of their own (see views/stores/storeSections.js).
 */
const STORE_KINDS = [
  { value: 'local', icon: '🏪', path: '/stores/create', storeType: 'syrian' },
  { value: 'restaurant', icon: '🍽️', path: '/restaurants/create', storeType: null },
  { value: 'pharmacy', icon: '💊', path: '/pharmacies/create', storeType: null },
]

const emptyForm = () => ({
  email: '',
  phone: '',
  password: '',
  first_name: '',
  last_name: '',
})

/**
 * @param {string} kind
 * @param {number | string} sellerId
 */
function storeCreatePath(kind, sellerId) {
  const target = STORE_KINDS.find((k) => k.value === kind) ?? STORE_KINDS[0]
  const params = new URLSearchParams({ seller_id: String(sellerId) })
  if (target.storeType) params.set('store_type', target.storeType)
  return `${target.path}?${params.toString()}`
}

export function SellerCreatePage() {
  const { t } = useTranslation('pages')
  const navigate = useNavigate()
  const { createSeller, saving } = useSellersViewModel({ fetchOnMount: false })
  const [form, setForm] = useState(emptyForm)
  const [storeKind, setStoreKind] = useState(/** @type {string | null} */ (null))
  const [error, setError] = useState(null)

  function handleChange(ev) {
    const { name, value } = ev.target
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  async function handleSubmit(ev) {
    ev.preventDefault()
    setError(null)
    if (!storeKind) {
      setError(t('sellers.create.storeKindErr'))
      return
    }
    const phoneTrim = form.phone.trim()
    if (phoneTrim && phoneTrim.length !== 10) {
      setError(t('sellers.create.phoneErr'))
      return
    }
    try {
      const payload = {
        email: form.email.trim(),
        password: form.password,
        first_name: form.first_name.trim() || null,
        last_name: form.last_name.trim() || null,
        phone: phoneTrim.length ? phoneTrim : null,
      }
      const data = await createSeller(payload)
      message.success(t('sellers.create.successTitle', { id: data.id }))
      navigate(storeCreatePath(storeKind, data.id))
    } catch (err) {
      setError(err?.message ?? t('sellers.create.failed'))
    }
  }

  return (
    <div className="space-y-6">
      {error ? <Alert type="error" title={error} showIcon /> : null}

      <Card title={t('sellers.create.title')}>
        <p className="text-sm text-slate-600 mb-4">{t('sellers.create.hint')}</p>

        <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
          <fieldset className="md:col-span-2 flex flex-col gap-2 text-sm text-slate-900">
            <legend className="font-medium mb-2">{t('sellers.create.storeKind')}</legend>
            <div className="grid gap-3 sm:grid-cols-3" role="radiogroup">
              {STORE_KINDS.map((kind) => {
                const selected = storeKind === kind.value
                return (
                  <button
                    key={kind.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setStoreKind(kind.value)}
                    className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-start transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7D29] focus-visible:ring-offset-2 ${
                      selected
                        ? 'border-[#FF7D29] bg-orange-50 ring-1 ring-[#FF7D29]'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <span className="text-2xl" aria-hidden="true">
                      {kind.icon}
                    </span>
                    <span className="flex flex-col">
                      <span className="font-medium text-slate-900">
                        {t(`sellers.create.storeKinds.${kind.value}`)}
                      </span>
                      <span className="text-xs text-slate-500">
                        {t(`sellers.create.storeKindDesc.${kind.value}`)}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
            <span className="text-xs text-slate-500">{t('sellers.create.storeKindHint')}</span>
          </fieldset>

          <Input
            label={t('sellers.create.email')}
            name="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={handleChange}
            required
          />
          <Input
            label={t('sellers.create.phone')}
            name="phone"
            type="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={handleChange}
            description={t('sellers.create.phoneDesc')}
          />
          <Input
            label={t('sellers.create.password')}
            name="password"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={handleChange}
            required
            minLength={8}
            description={t('sellers.create.passwordDesc')}
            className="md:col-span-2"
          />
          <Input
            label={t('sellers.create.firstName')}
            name="first_name"
            value={form.first_name}
            onChange={handleChange}
          />
          <Input
            label={t('sellers.create.lastName')}
            name="last_name"
            value={form.last_name}
            onChange={handleChange}
          />

          <div className="md:col-span-2 flex justify-end gap-3 pt-2 flex-wrap">
            <Button as={Link} variant="ghost" to="/sellers">
              {t('sellers.create.cancel')}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? t('sellers.create.submitting') : t('sellers.create.submit')}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
