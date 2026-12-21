// «فلاتر متقدمة» of the orders list: the exact statuses (the tabs group them) and the order /
// customer / amount filters that used to hide in the column headers. Changes apply as you type.
import { useTranslation } from 'react-i18next'
import { Badge, Button, Checkbox, Input, Popover, Select } from 'antd'
import { FilterOutlined } from '@ant-design/icons'
import { countAdvancedFilters } from './ordersListQuery.js'

/**
 * @param {{
 *   filters: import('./ordersListQuery.js').OrdersListFilters,
 *   statuses: string[],
 *   showDriverFilter?: boolean,
 *   onChange: (patch: Partial<import('./ordersListQuery.js').OrdersListFilters>) => void,
 * }} props
 */
export function OrdersAdvancedFilters({ filters, statuses, showDriverFilter = false, onChange }) {
  const { t } = useTranslation('pages')
  const active = countAdvancedFilters(filters)

  const content = (
    <div className="w-[min(20rem,80vw)] space-y-3" onKeyDown={(e) => e.stopPropagation()}>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-slate-600">{t('orders.statusesPlaceholder')}</span>
        <Select
          mode="multiple"
          allowClear
          className="w-full"
          placeholder={t('orders.filterByStatus')}
          value={filters.statuses}
          onChange={(value) => onChange({ statuses: value })}
          options={statuses.map((s) => ({ value: s, label: t(`orders.status.${s}`) }))}
        />
      </label>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-slate-600">{t('orders.colOrder')}</span>
        <Input
          allowClear
          placeholder={t('orders.filterOrder')}
          value={filters.order}
          onChange={(e) => onChange({ order: e.target.value })}
        />
      </label>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-slate-600">{t('orders.colCustomer')}</span>
        <Input
          allowClear
          placeholder={t('orders.filterCustomer')}
          value={filters.customer}
          onChange={(e) => onChange({ customer: e.target.value })}
        />
      </label>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-slate-600">{t('orders.filterAmount')}</span>
        <Input
          allowClear
          inputMode="decimal"
          placeholder={t('orders.filterTotal')}
          value={filters.total}
          onChange={(e) => onChange({ total: e.target.value })}
        />
      </label>
      {showDriverFilter ? (
        // The dashboard's «بانتظار سائق» card opens the list with this on (and «مؤكد»).
        <Checkbox
          checked={filters.driver === 'none'}
          onChange={(e) => onChange({ driver: e.target.checked ? 'none' : '' })}
        >
          {t('orders.advancedFilters.noDriver')}
        </Checkbox>
      ) : null}
      <div className="flex justify-end">
        <Button
          size="small"
          disabled={!active}
          onClick={() => onChange({ statuses: [], order: '', customer: '', total: '', driver: '' })}
        >
          {t('orders.advancedFilters.clear')}
        </Button>
      </div>
    </div>
  )

  return (
    <Popover trigger="click" placement="bottomLeft" content={content} title={t('orders.advancedFilters.title')}>
      <Badge count={active} size="small" offset={[-4, 4]}>
        <Button icon={<FilterOutlined />}>{t('orders.advancedFilters.title')}</Button>
      </Badge>
    </Popover>
  )
}
