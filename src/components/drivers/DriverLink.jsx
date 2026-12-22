import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useAuthStore, isAdminRole } from '../../store/authStore.js'
import { driverPath } from '../../utils/driverProfile.js'

/**
 * A delivery worker's name, linked to their page. The page is the admin's only, so anyone else
 * gets the name as plain text.
 *
 * @param {{ id?: unknown; name?: string | null; className?: string }} props
 */
export function DriverLink({ id, name, className = '' }) {
  const { t } = useTranslation('pages')
  const role = useAuthStore((s) => s.user?.role)
  const path = driverPath(id)
  const known = String(name ?? '').trim()
  const label = known && known !== '—' ? known : path ? t('driver.unnamed', { id }) : t('shared.emDash')

  if (!path || !isAdminRole(role)) return <bdi className={className}>{label}</bdi>
  return (
    <Link
      to={path}
      title={t('driver.openPage')}
      className={`font-medium text-[#FF7D29] hover:underline ${className}`}
    >
      {/* A driver without a name is shown by phone: keep its «+» on the left. */}
      <bdi>{label}</bdi>
    </Link>
  )
}
