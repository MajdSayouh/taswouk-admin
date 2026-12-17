// The products list by section (owner, 2026-12-17): the section tabs with their counts, a section's
// stores to pick from, and the colored «القسم» tag of a row. Colors, icons and names:
// constants/services.js. Which tabs and stores: views/products/productListSections.js.
import { Select, Tabs, Tag, Tooltip } from 'antd'
import { useTranslation } from 'react-i18next'

/**
 * A product count from the stores' `all_products_count`: inactive products are in it, so it says
 * so on hover (owner, 2026-12-17). Nothing when the backend sends no count.
 * @param {{ count: number | null | undefined, active?: boolean }} props
 */
export function ProductCountBadge({ count, active = false }) {
  const { t } = useTranslation('pages')
  if (typeof count !== 'number') return null
  return (
    <Tooltip title={t('services.list.countHint')}>
      <span
        className={[
          'min-w-5 rounded-full px-1.5 text-center text-xs tabular-nums',
          active ? 'bg-white/80 text-slate-700' : 'bg-slate-100 text-slate-600',
        ].join(' ')}
      >
        {count.toLocaleString()}
      </span>
    </Tooltip>
  )
}

/**
 * The section of a product row: its light color with the section's dot.
 * @param {{ service: import('../../constants/services.js').ProductService | null }} props
 */
export function ProductServiceTag({ service }) {
  const { t } = useTranslation('pages')
  if (!service) return <span className="text-slate-400">—</span>
  return (
    <Tag
      className="!me-0 whitespace-nowrap"
      style={{ backgroundColor: service.bg, borderColor: `${service.dot}80`, color: '#334155' }}
    >
      {/* Its own flex box: antd's `.ant-tag { display: inline-block }` outranks Tailwind's classes. */}
      <span className="inline-flex items-center gap-1.5">
        <span
          className="inline-block h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: service.dot }}
          aria-hidden="true"
        />
        {t(`${service.i18n}.name`)}
      </span>
    </Tag>
  )
}

/**
 * الكل · متاجر محلية · ماركت · مطاعم · صيدليات, each with its product count.
 * @param {{
 *   tabs: import('../../views/products/productListSections.js').ProductListTab[]
 *   activeKey: string
 *   onChange: (key: string) => void
 * }} props
 */
export function ProductServiceTabs({ tabs, activeKey, onChange }) {
  const { t } = useTranslation('pages')
  return (
    <Tabs
      activeKey={activeKey}
      onChange={onChange}
      items={tabs.map((tab) => ({
        key: tab.key,
        label: (
          <span className="inline-flex items-center gap-1.5">
            {tab.service ? (
              <span
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: tab.service.dot }}
                aria-hidden="true"
              />
            ) : null}
            {tab.service ? t(`${tab.service.i18n}.plural`) : t('services.list.all')}
            <ProductCountBadge count={tab.productCount} />
          </span>
        ),
      }))}
    />
  )
}

/**
 * @param {{ id?: string | number, name?: string | null }} store
 * @param {import('i18next').TFunction} t
 */
function storeLabel(store, t) {
  return store?.name != null && String(store.name).trim()
    ? t('shared.storeNamed', { name: store.name, id: store.id })
    : t('shared.storeNumber', { id: store?.id })
}

/**
 * A section tab's stores, each with its product count: buttons, or a Select with search when the
 * section has many (`sectionStorePickerKind`, owner, 2026-12-17).
 * @param {{
 *   service: import('../../constants/services.js').ProductService
 *   stores: Array<{ id?: string | number, name?: string | null, allProductsCount?: number | null }>
 *   asSelect: boolean
 *   value: string | null
 *   onChange: (storeId: string) => void
 * }} props
 */
export function SectionStorePicker({ service, stores, asSelect, value, onChange }) {
  const { t } = useTranslation('pages')
  if (stores.length === 0) return null
  const label = t('services.list.storeLabel')

  if (asSelect) {
    return (
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-slate-700">{label}</span>
        <Select
          showSearch
          optionFilterProp="label"
          aria-label={label}
          placeholder={t('services.list.pickStore')}
          className="w-full sm:w-80"
          value={value ?? undefined}
          onChange={(next) => onChange(String(next))}
          options={stores.map((store) => ({
            value: String(store?.id ?? ''),
            label: storeLabel(store, t),
            count: store?.allProductsCount,
          }))}
          optionRender={(option) => (
            <span className="flex items-center justify-between gap-3">
              <span className="truncate">{option.label}</span>
              <ProductCountBadge count={option.data.count} />
            </span>
          )}
        />
      </div>
    )
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      <span className="text-sm font-medium text-slate-700">{label}</span>
      {stores.map((store) => {
        const id = String(store?.id ?? '')
        const selected = id === value
        return (
          <button
            key={id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(id)}
            className={[
              'inline-flex min-h-9 items-center gap-2 rounded-full border px-3 py-1 text-sm transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7D29] focus-visible:ring-offset-1',
              selected ? 'font-semibold text-slate-900' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
            ].join(' ')}
            style={selected ? { backgroundColor: service.bg, borderColor: service.dot } : undefined}
          >
            {storeLabel(store, t)}
            <ProductCountBadge count={store?.allProductsCount} active={selected} />
          </button>
        )
      })}
    </div>
  )
}
