import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useAuthStore, isAdminRole } from '../../store/authStore.js'
import { sellerPath } from '../../utils/sellerProfile.js'

/**
 * A merchant's name or id, linked to their page. The page is the admin's only, so anyone else gets
 * plain text.
 *
 * @param {{ id?: unknown; name?: string | null }} props
 */
export function SellerLink({ id, name }) {
  const { t } = useTranslation('pages')
  const role = useAuthStore((s) => s.user?.role)
  const path = sellerPath(id)
  const known = String(name ?? '').trim()
  const label = known && known !== '—' ? known : path ? t('seller.unnamed', { id }) : t('shared.emDash')

  if (!path || !isAdminRole(role)) return <bdi>{label}</bdi>
  return (
    <Link
      to={path}
      title={t('seller.openPage')}
      className="font-medium text-[#FF7D29] hover:underline"
    >
      <bdi>{label}</bdi>
    </Link>
  )
}
