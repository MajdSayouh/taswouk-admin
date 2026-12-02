import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Skeleton } from 'antd'
import { Card } from '../ui/Card'
import { PRODUCT_COUNT_SECTIONS } from '../../utils/storeProductCounts.js'

/** Where each tile leads: the page that lists that section's stores. */
const SECTION_LINKS = {
  syrian: '/stores?type=syrian',
  global: '/stores?type=global',
  mall: '/malls',
  restaurant: '/restaurants',
  pharmacy: '/pharmacies',
}

function Tile({ to, label, value, loading, emphasis = false }) {
  return (
    <Link
      to={to}
      className="block rounded-lg border border-slate-200 bg-white px-3 py-3 transition-colors hover:border-[#FF7D29]"
    >
      <p className="text-xs text-slate-500">{label}</p>
      {loading ? (
        <Skeleton.Input active size="small" className="!h-7 !w-20 !min-w-0 mt-1" />
      ) : (
        <p
          className={`mt-1 text-xl font-semibold tabular-nums ${
            emphasis ? 'text-[#FF7D29]' : 'text-slate-900'
          }`}
        >
          {value == null ? '—' : value.toLocaleString()}
        </p>
      )}
    </Link>
  )
}

/**
 * Product counts for the whole catalogue and per section (local stores,
 * global stores, markets, restaurants, pharmacies). Admin-only, like the
 * restaurant and pharmacy pages the tiles open.
 *
 * @param {{
 *   total: number | null
 *   totalLoading: boolean
 *   bySection: Record<string, number> | null
 *   sectionsLoading: boolean
 * }} props
 */
export function ProductsBySectionCard({ total, totalLoading, bySection, sectionsLoading }) {
  const { t } = useTranslation('pages')
  return (
    <Card title={t('dashboard.productsBySection.title')}>
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Tile
          to="/products"
          label={t('dashboard.productsBySection.all')}
          value={total}
          loading={totalLoading}
          emphasis
        />
        {PRODUCT_COUNT_SECTIONS.map((type) => (
          <Tile
            key={type}
            to={SECTION_LINKS[type]}
            label={t(`dashboard.productsBySection.${type}`)}
            value={bySection ? bySection[type] : null}
            loading={sectionsLoading}
          />
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">{t('dashboard.productsBySection.hint')}</p>
    </Card>
  )
}
