// View: «العملاء النشطون» — who bought at least once in the last N days (30 by default), with
// filters — GET /api/customers/active. The filters live in the URL, so the list can be shared.
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Alert, Checkbox, Empty, Input, InputNumber, Select, Table, Tag } from 'antd'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { CustomerLink } from '../../components/customers/CustomerLink.jsx'
import { DASHBOARD_TABLE_PROPS } from '../../components/tables/tableDefaults.js'
import { queryKeys } from '../../query/queryKeys.js'
import { getActiveCustomers } from '../../services/customerService.js'
import {
  ACTIVE_DAYS,
  ACTIVE_SORTS,
  activeCustomersParams,
  hasNarrowingFilters,
  readActiveFilters,
  writeActiveFilters,
} from '../../utils/activeCustomers.js'
import { parseInstant } from '../../utils/deliveryTime.js'
import { formatSyp } from '../../utils/externalOrder.js'

const when = (value) => parseInstant(value)?.toLocaleString() ?? '—'
const day = (value) => parseInstant(value)?.toLocaleDateString() ?? '—'

function Stat({ label, value }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{value}</div>
    </div>
  )
}

export function ActiveCustomersPage() {
  const { t } = useTranslation('pages')
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = useMemo(() => readActiveFilters(searchParams), [searchParams])
  const params = useMemo(() => activeCustomersParams(filters), [filters])

  /** Any filter change goes back to page 1; only the pager keeps its page. */
  const update = (patch) => {
    const next = { ...filters, page: 1, ...patch }
    setSearchParams(writeActiveFilters(next), { replace: true })
  }

  // The search box answers each keystroke; the request waits until typing stops.
  const [searchText, setSearchText] = useState(filters.search)
  useEffect(() => setSearchText(filters.search), [filters.search])
  useEffect(() => {
    if (searchText === filters.search) return undefined
    const timer = setTimeout(() => update({ search: searchText }), 400)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText])

  const query = useQuery({
    queryKey: queryKeys.orders.activeCustomers(params),
    queryFn: ({ signal }) => getActiveCustomers(params, { signal }),
    placeholderData: keepPreviousData,
  })
  const data = query.data

  const governorateOptions = useMemo(() => {
    const names = new Set(data?.governorates ?? [])
    if (filters.governorate) names.add(filters.governorate)
    return [...names].map((name) => ({ value: name, label: name }))
  }, [data?.governorates, filters.governorate])

  const columns = [
    {
      title: t('adminUsers.colName'),
      key: 'name',
      render: (_, row) => (
        <div className="flex flex-col">
          <CustomerLink id={row.id} name={row.name || row.phone} />
          <span className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
            <span className="tabular-nums">#{row.id}</span>
            {row.role && row.role !== 'CUSTOMER' ? (
              <Tag className="!m-0">{t(`adminUsers.role.${row.role}`, { defaultValue: row.role })}</Tag>
            ) : null}
            {row.isDeleted ? <Tag color="red" className="!m-0">{t('customer.deleted')}</Tag> : null}
            {!row.isActive && !row.isDeleted ? (
              <Tag color="orange" className="!m-0">{t('activeCustomers.disabled')}</Tag>
            ) : null}
          </span>
        </div>
      ),
    },
    {
      title: t('adminUsers.colPhone'),
      dataIndex: 'phone',
      render: (phone) => (phone ? <bdi className="tabular-nums">{phone}</bdi> : t('shared.emDash')),
    },
    {
      title: t('adminUsers.colGovernorate'),
      dataIndex: 'governorate',
      render: (g) => g || t('shared.emDash'),
    },
    {
      title: t('activeCustomers.orders'),
      dataIndex: 'ordersCount',
      align: 'center',
      render: (n, row) => (
        <span className="tabular-nums" title={t('activeCustomers.deliveredOf', { count: row.deliveredCount })}>
          {n.toLocaleString()}
          {filters.deliveredOnly ? null : (
            <span className="text-xs text-slate-400"> ({row.deliveredCount.toLocaleString()})</span>
          )}
        </span>
      ),
    },
    {
      title: t('activeCustomers.amount'),
      dataIndex: 'amount',
      render: (n) => <span className="tabular-nums">{formatSyp(n)}</span>,
    },
    {
      title: t('customer.lastOrder'),
      dataIndex: 'lastOrderAt',
      render: (v) => <span className="tabular-nums">{when(v)}</span>,
    },
    {
      title: t('activeCustomers.firstInPeriod'),
      dataIndex: 'firstOrderAt',
      render: (v) => <span className="tabular-nums">{when(v)}</span>,
    },
    {
      title: t('customer.joinedAt'),
      dataIndex: 'joinedAt',
      render: (v) => <span className="tabular-nums">{day(v)}</span>,
    },
  ]

  const narrowed = hasNarrowingFilters(filters)
  const periodLabel = t('activeCustomers.lastDays', { count: filters.days })

  return (
    <div className="space-y-6">
      {query.error ? (
        <Alert
          type="error"
          title={t('activeCustomers.loadError')}
          description={query.error?.message}
          showIcon
          action={
            <Button type="button" variant="ghost" onClick={() => query.refetch()}>
              {t('shared.retry')}
            </Button>
          }
        />
      ) : null}

      <Card title={t('activeCustomers.title', { count: data?.activeCount ?? 0 })}>
        <div className="space-y-4">
          <p className="m-0 text-sm text-slate-600">
            {t(filters.deliveredOnly ? 'activeCustomers.introDelivered' : 'activeCustomers.intro', {
              period: periodLabel,
            })}
          </p>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label={t('activeCustomers.statActive')} value={(data?.activeCount ?? 0).toLocaleString()} />
            <Stat label={t('activeCustomers.statMatching')} value={(data?.total ?? 0).toLocaleString()} />
            <Stat label={t('activeCustomers.statOrders')} value={(data?.ordersCount ?? 0).toLocaleString()} />
            <Stat label={t('activeCustomers.statAmount')} value={formatSyp(data?.amount ?? 0)} />
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs text-slate-500">
              {t('activeCustomers.period')}
              <Select
                className="w-40"
                value={filters.days}
                onChange={(days) => update({ days })}
                options={ACTIVE_DAYS.map((d) => ({ value: d, label: t('activeCustomers.lastDays', { count: d }) }))}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-500">
              {t('adminUsers.colGovernorate')}
              <Select
                className="w-40"
                allowClear
                placeholder={t('activeCustomers.allGovernorates')}
                value={filters.governorate || undefined}
                onChange={(governorate) => update({ governorate: governorate ?? '' })}
                options={governorateOptions}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-500">
              {t('activeCustomers.minOrders')}
              <InputNumber
                className="!w-28"
                min={1}
                max={1000}
                precision={0}
                value={filters.minOrders}
                onChange={(n) => update({ minOrders: Number.isInteger(n) && n >= 1 ? n : 1 })}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-500">
              {t('activeCustomers.sortBy')}
              <Select
                className="w-44"
                value={filters.sort}
                onChange={(sort) => update({ sort })}
                options={ACTIVE_SORTS.map((s) => ({ value: s, label: t(`activeCustomers.sort.${s}`) }))}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-500 grow sm:max-w-xs">
              {t('activeCustomers.search')}
              <Input
                allowClear
                value={searchText}
                maxLength={100}
                placeholder={t('activeCustomers.searchPlaceholder')}
                onChange={(e) => setSearchText(e.target.value)}
              />
            </label>
            <Checkbox
              className="pb-1"
              checked={filters.deliveredOnly}
              onChange={(e) => update({ deliveredOnly: e.target.checked })}
            >
              {t('activeCustomers.deliveredOnly')}
            </Checkbox>
            {narrowed ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setSearchText('')
                  update({ deliveredOnly: false, search: '', governorate: '', minOrders: 1 })
                }}
              >
                {t('activeCustomers.clearFilters')}
              </Button>
            ) : null}
          </div>

          <Table
            rowKey={(row) => String(row.id)}
            loading={query.isFetching}
            columns={columns}
            dataSource={data?.items ?? []}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={t(narrowed ? 'activeCustomers.noMatch' : 'activeCustomers.empty', {
                    period: periodLabel,
                  })}
                />
              ),
            }}
            pagination={{
              current: filters.page,
              pageSize: data?.pageSize ?? 20,
              total: data?.total ?? 0,
              showSizeChanger: false,
              onChange: (page) => update({ page }),
              showTotal: (total) => t('activeCustomers.paginationTotal', { count: total }),
            }}
            {...DASHBOARD_TABLE_PROPS}
          />
        </div>
      </Card>
    </div>
  )
}
