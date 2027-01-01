// Admin: PUT /api/accounts/admin/users/seller/{id} — UpdateSellerSchema.
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { Alert, Spin, Switch, Popconfirm, message } from 'antd'
import * as adminService from '../../services/adminService.js'
import { buildSellerUpdatePayload } from '../../models/Seller.js'
import { queryKeys } from '../../query/queryKeys.js'
import { useSellersViewModel } from '../../viewmodels/useSellersViewModel.js'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'

export function SellerEditPage() {
  const { t } = useTranslation('pages')
  const { id } = useParams()
  const navigate = useNavigate()
  const { updateSeller, deleteSeller, setSellerPassword, settingPassword } =
    useSellersViewModel({ fetchOnMount: false })
  const [form, setForm] = useState({
    email: '',
    phone: '',
    first_name: '',
    last_name: '',
    residence: '',
    is_active: true,
    is_verified: false,
  })
  const [submitting, setSubmitting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState(null)
  const [passwordForm, setPasswordForm] = useState({ newPassword: '', confirmPassword: '' })
  const [passwordError, setPasswordError] = useState(null)

  const detailQuery = useQuery({
    // Not the sellers list: it leaves out the markets' owners, whose page links here too.
    queryKey: queryKeys.sellers.profile(id),
    queryFn: ({ signal }) => adminService.getSellerProfile(id, { signal }),
    enabled: id != null && id !== '',
  })

  const row = detailQuery.data

  useEffect(() => {
    if (!row) return
    setForm({
      email: row.email ?? '',
      phone: row.phone ?? '',
      first_name: row.firstName ?? '',
      last_name: row.lastName ?? '',
      residence: row.residence ?? '',
      is_active: row.isActive,
      is_verified: row.isVerified,
    })
  }, [row])

  function handleChange(ev) {
    const { name, value } = ev.target
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  async function handleSubmit(ev) {
    ev.preventDefault()
    setError(null)
    const emailTrim = form.email.trim()
    if (!emailTrim) {
      setError(t('sellers.edit.emailRequired'))
      return
    }
    const phoneTrim = form.phone.trim()
    if (phoneTrim && phoneTrim.length !== 10) {
      setError(t('sellers.edit.phoneRule'))
      return
    }
    setSubmitting(true)
    try {
      await updateSeller(id, buildSellerUpdatePayload(form))
      message.success(t('sellers.edit.updated'))
      navigate('/sellers')
    } catch (err) {
      setError(err?.message ?? t('sellers.edit.updateErr'))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    try {
      await deleteSeller(id)
      message.success(t('sellers.edit.deleted'))
      navigate('/sellers')
    } catch (err) {
      message.error(err?.message ?? t('sellers.edit.deleteErr'))
    } finally {
      setDeleting(false)
    }
  }

  async function handleSetPassword() {
    setPasswordError(null)

    if (passwordForm.newPassword.length < 8) {
      setPasswordError(t('sellers.edit.passwordMinLength'))
      return
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError(t('sellers.edit.passwordMismatch'))
      return
    }

    try {
      await setSellerPassword(id, passwordForm.newPassword)
      setPasswordForm({ newPassword: '', confirmPassword: '' })
      message.success(t('sellers.edit.passwordChanged'))
    } catch (err) {
      setPasswordError(err?.message ?? t('sellers.edit.passwordChangeErr'))
    }
  }

  if (detailQuery.isLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spin size="large" />
      </div>
    )
  }

  const loadError = detailQuery.error?.message ?? null
  if (loadError || detailQuery.isError) {
    const notFound = detailQuery.error?.status === 404
    return (
      <div className="space-y-4">
        <Alert
          type="error"
          title={notFound ? t('sellers.edit.loadErr') : loadError || t('sellers.edit.loadErr')}
          showIcon
        />
        <Button as={Link} variant="ghost" to="/sellers">
          {t('sellers.edit.back')}
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {error ? <Alert type="error" title={error} showIcon /> : null}

      <Card title={t('sellers.edit.title', { id })}>
        <p className="text-sm text-slate-600 mb-4">{t('sellers.edit.hint')}</p>
        <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
          <Input
            label={t('sellers.edit.email')}
            name="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={handleChange}
            required
            className="md:col-span-2"
          />
          <Input
            label={t('sellers.edit.phone')}
            name="phone"
            type="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={handleChange}
            description={t('sellers.edit.phoneDesc')}
          />
          <Input
            label={t('sellers.edit.firstName')}
            name="first_name"
            value={form.first_name}
            onChange={handleChange}
          />
          <Input
            label={t('sellers.edit.lastName')}
            name="last_name"
            value={form.last_name}
            onChange={handleChange}
          />
          <Input
            label={t('sellers.edit.residence')}
            name="residence"
            value={form.residence}
            onChange={handleChange}
            maxLength={255}
            className="md:col-span-2"
          />

          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none md:col-span-2">
            <span className="text-sm font-medium text-slate-800">{t('sellers.edit.active')}</span>
            <Switch
              checked={form.is_active}
              onChange={(checked) => setForm((prev) => ({ ...prev, is_active: checked }))}
            />
          </label>
          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none md:col-span-2">
            <span className="text-sm font-medium text-slate-800">{t('sellers.edit.verified')}</span>
            <Switch
              checked={form.is_verified}
              onChange={(checked) => setForm((prev) => ({ ...prev, is_verified: checked }))}
            />
          </label>

          <div className="md:col-span-2 flex justify-end gap-3 pt-2">
            <Button as={Link} variant="ghost" to="/sellers">
              {t('sellers.edit.cancel')}
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? t('sellers.edit.saving') : t('sellers.edit.submit')}
            </Button>
          </div>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-200">
          <Popconfirm
            title={t('sellers.edit.deleteTitle')}
            description={t('sellers.edit.deleteDesc')}
            okText={t('shared.delete')}
            cancelText={t('shared.cancel')}
            okButtonProps={{ danger: true, loading: deleting }}
            onConfirm={handleDelete}
          >
            <button
              type="button"
              className="text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-50"
              disabled={deleting}
            >
              {t('sellers.edit.deleteBtn')}
            </button>
          </Popconfirm>
        </div>
      </Card>

      <Card title={t('sellers.edit.passwordTitle')}>
        <Alert
          type="warning"
          title={t('sellers.edit.passwordWarningTitle')}
          description={t('sellers.edit.passwordWarningDesc')}
          showIcon
          className="mb-4"
        />
        {passwordError ? (
          <Alert type="error" title={passwordError} showIcon className="mb-4" />
        ) : null}
        <form onSubmit={(ev) => ev.preventDefault()} className="grid gap-4 md:grid-cols-2">
          <Input
            label={t('sellers.edit.newPassword')}
            name="newPassword"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={passwordForm.newPassword}
            onChange={(ev) =>
              setPasswordForm((prev) => ({ ...prev, newPassword: ev.target.value }))
            }
            description={t('sellers.edit.passwordDesc')}
            required
          />
          <Input
            label={t('sellers.edit.confirmPassword')}
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={passwordForm.confirmPassword}
            onChange={(ev) =>
              setPasswordForm((prev) => ({ ...prev, confirmPassword: ev.target.value }))
            }
            required
          />
          <div className="md:col-span-2 flex justify-end">
            <Popconfirm
              title={t('sellers.edit.passwordConfirmTitle')}
              description={t('sellers.edit.passwordConfirmDesc')}
              okText={t('sellers.edit.passwordConfirmAction')}
              cancelText={t('shared.cancel')}
              okButtonProps={{ danger: true, loading: settingPassword }}
              onConfirm={handleSetPassword}
              disabled={settingPassword}
            >
              <Button
                type="button"
                disabled={
                  settingPassword ||
                  passwordForm.newPassword.length < 8 ||
                  passwordForm.confirmPassword.length < 8
                }
              >
                {settingPassword
                  ? t('sellers.edit.passwordChanging')
                  : t('sellers.edit.passwordSubmit')}
              </Button>
            </Popconfirm>
          </div>
        </form>
      </Card>
    </div>
  )
}
