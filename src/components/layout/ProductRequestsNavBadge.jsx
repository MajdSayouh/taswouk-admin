// New «مطالبة بالمنتج» requests, beside the page's name. Rendered only where the admin menu has it.
import { Badge } from 'antd'
import { useNewProductRequestsCount } from '../../viewmodels/useProductRequestsViewModel.js'

export function ProductRequestsNavBadge() {
  const count = useNewProductRequestsCount()
  if (!count) return null
  return <Badge count={count} overflowCount={99} size="small" className="ms-1" />
}
