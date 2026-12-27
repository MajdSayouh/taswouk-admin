// «سجل الطلبات» of one store (owner, 2026-12-27): «عند النقر على متجر محلي يجب ان يظهر في صفحته رابط
// "سجل الطلبات" و عند النقر عليه يظهر سجل طلبات المتجر». A store opens on its products page, which had no
// orders: they sat at the bottom of «تعديل» only (owner, 2026-12-26). This is that same log, on its own
// page, reached from the store's products page. Admins only, as the log is.
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import * as storeService from '../../services/storeService.js'
import { queryKeys } from '../../query/queryKeys.js'
import { StoreOrdersCard } from '../../components/stores/StoreOrdersTable.jsx'
import { storeProductPaths } from '../../constants/services.js'

const PILL =
  'rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-[#FF7D29] hover:text-[#FF7D29]'

export function StoreOrdersPage() {
  const { t } = useTranslation('pages')
  const { id } = useParams()
  // The same query as the store's own page, so going between them asks once.
  const storeQuery = useQuery({
    queryKey: queryKeys.stores.detail(id),
    queryFn: () => storeService.getStore(id),
    enabled: id != null && id !== '',
  })
  const raw = storeQuery.data
  const name = String(raw?.name ?? '').trim()

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold text-slate-800">
          {name ? t('stores.orders.logTitle', { name }) : t('stores.orders.log')}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          {raw ? (
            <Link to={storeProductPaths({ storeType: raw.store_type, storeId: id }).list} className={PILL}>
              {t('stores.orders.storeProducts')}
            </Link>
          ) : null}
          <Link to={`/stores/${encodeURIComponent(String(id ?? ''))}/edit`} className={PILL}>
            {t('stores.orders.editStore')}
          </Link>
        </div>
      </div>
      <StoreOrdersCard kind="store" storeId={id} />
    </div>
  )
}
