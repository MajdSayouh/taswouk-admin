import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useAuthStore, isAdminRole } from '../../store/authStore.js'
import { customerPath } from '../../utils/customerProfile.js'

/**
 * A customer's name, linked to their page. The page is the admin's only, so anyone else — and a
 * row without the customer's id — gets the name as plain text.
 *
 * @param {{ id?: unknown; name?: string | null; className?: string; onClick?: () => void }} props
 */
export function CustomerLink({ id, name, className = '', onClick }) {
  const { t } = useTranslation('pages')
  const role = useAuthStore((s) => s.user?.role)
  const path = customerPath(id)
  const known = String(name ?? '').trim()
  const label = known && known !== '—' ? known : path ? t('customer.unnamed', { id }) : t('shared.emDash')

  if (!path || !isAdminRole(role)) return <bdi className={className}>{label}</bdi>
  return (
    <Link
      to={path}
      title={t('customer.openPage')}
      className={`font-medium text-[#FF7D29] hover:underline ${className}`}
      onClick={(e) => {
        // Rows around it open the order on click.
        e.stopPropagation()
        // A new tab leaves this page as it is.
        if (!e.ctrlKey && !e.metaKey && !e.shiftKey) onClick?.()
      }}
    >
      {/* A customer without a name is shown by phone: keep its «+» on the left. */}
      <bdi>{label}</bdi>
    </Link>
  )
}
