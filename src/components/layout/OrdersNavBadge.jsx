// Count of orders still «قيد الانتظار» on the "Orders" nav item. The orders item is shown to
// every dashboard user, so the admin check lives in usePendingOrders, not in dashboardNav.js.
import { Badge } from 'antd'
import { useTranslation } from 'react-i18next'
import { usePendingOrdersCount } from '../../viewmodels/usePendingOrdersViewModel.js'

export function OrdersNavBadge() {
  const { t } = useTranslation()
  const count = usePendingOrdersCount()
  if (!count) return null
  return (
    <Badge
      count={count}
      overflowCount={99}
      size="small"
      className="ms-1"
      title={t('newOrders.badgeTitle', { count })}
    />
  )
}
