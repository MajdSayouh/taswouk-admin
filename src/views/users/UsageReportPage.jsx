// View: «سلوك المستخدمين» — what people open and press most in the app (owner, 2026-12-20)
// — GET /api/usage/admin/report. Counts and devices only: nobody is named.
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { Alert, Checkbox, Empty, Segmented, Select, Table } from 'antd'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { DASHBOARD_TABLE_PROPS } from '../../components/tables/tableDefaults.js'
import { SYRIAN_GOVERNORATE_OPTIONS } from '../../constants/syrianGovernorates.js'
import { queryKeys } from '../../query/queryKeys.js'
import { getUsageReport } from '../../services/usageService.js'
import {
  USAGE_DAYS,
  USAGE_EVENTS,
  readUsageFilters,
  usageReportParams,
  usageTargetLink,
  writeUsageFilters,
} from '../../utils/usageReport.js'

const BAR_FILL = '#FF7D29'

function DayTooltip({ active, payload, unit }) {
  if (!active || !payload?.length) return null
  const { day, count } = payload[0].payload
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm" dir="auto">
      <div className="text-sm font-semibold tabular-nums text-slate-900">
        {unit}: {count.toLocaleString()}
      </div>
      <div className="tabular-nums text-slate-500">{day}</div>
    </div>
  )
}

export function UsageReportPage() {
  const { t } = useTranslation('pages')
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = useMemo(() => readUsageFilters(searchParams), [searchParams])
  const params = useMemo(() => usageReportParams(filters), [filters])
  const update = (patch) => setSearchParams(writeUsageFilters({ ...filters, ...patch }), { replace: true })

  const query = useQuery({
    queryKey: queryKeys.usageReport(params),
    queryFn: ({ signal }) => getUsageReport(params, { signal }),
    placeholderData: keepPreviousData,
  })
  // Another event's rows must not show under this event's headings while it loads.
  const stale = query.isPlaceholderData
  const data = stale ? undefined : query.data
  const unit = t(`usage.unit.${filters.event}`)

  const nameOf = (row) => {
    if (filters.event === 'screen_view') return t(`usage.screens.${row.target}`, { defaultValue: row.target })
    if (row.name === null) return t('usage.deleted', { id: row.target })
    return row.name || `#${row.target}`
  }

  const columns = [
    {
      title: '#',
      key: 'rank',
      width: 48,
      render: (_, __, index) => <span className="tabular-nums text-slate-500">{index + 1}</span>,
    },
    {
      title: t(`usage.target.${filters.event}`),
      key: 'name',
      render: (_, row) => {
        const to = usageTargetLink(filters.event, row)
        return to ? <Link to={to}>{nameOf(row)}</Link> : <bdi>{nameOf(row)}</bdi>
      },
    },
    {
      title: unit,
      key: 'count',
      render: (_, row) => (
        <div className="flex min-w-44 items-center gap-2">
          <span className="w-14 shrink-0 tabular-nums">{row.count.toLocaleString()}</span>
          <span className="h-2 grow" aria-hidden="true">
            <span
              className="block h-2 rounded-e"
              style={{ width: `${data?.top ? (row.count / data.top) * 100 : 0}%`, background: BAR_FILL }}
            />
          </span>
        </div>
      ),
    },
    {
      title: t('usage.devices'),
      dataIndex: 'devices',
      render: (n) => <span className="tabular-nums">{n === null ? t('shared.emDash') : n.toLocaleString()}</span>,
    },
    ...(filters.event === 'search' && !filters.notFoundOnly
      ? [
          {
            title: t('usage.notFound'),
            dataIndex: 'notFound',
            render: (n) => <span className="tabular-nums">{n.toLocaleString()}</span>,
          },
        ]
      : []),
  ]

  return (
    <div className="space-y-6">
      {query.error ? (
        <Alert
          type="error"
          title={t('usage.loadError')}
          description={query.error?.message}
          showIcon
          action={
            <Button type="button" variant="ghost" onClick={() => query.refetch()}>
              {t('shared.retry')}
            </Button>
          }
        />
      ) : null}

      <Card title={t('usage.title')}>
        <div className="space-y-4">
          <p className="m-0 text-sm text-slate-600">{t('usage.intro')}</p>
          <div className="max-w-full overflow-x-auto">
            <Segmented
              value={filters.event}
              onChange={(event) => update({ event })}
              options={USAGE_EVENTS.map((e) => ({ value: e, label: t(`usage.tab.${e}`) }))}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Select
              className="w-40"
              aria-label={t('usage.period')}
              value={filters.days}
              onChange={(days) => update({ days })}
              options={USAGE_DAYS.map((d) => ({ value: d, label: t(`usage.days.${d}`) }))}
            />
            <Select
              className="w-44"
              allowClear
              aria-label={t('adminUsers.colGovernorate')}
              placeholder={t('activeCustomers.allGovernorates')}
              value={filters.governorate || undefined}
              onChange={(governorate) => update({ governorate: governorate ?? '' })}
              options={SYRIAN_GOVERNORATE_OPTIONS}
            />
            {filters.event === 'search' ? (
              <Checkbox
                checked={filters.notFoundOnly}
                onChange={(e) => update({ notFoundOnly: e.target.checked })}
              >
                {t('usage.notFoundOnly')}
              </Checkbox>
            ) : null}
          </div>

          <div>
            <div className="text-xs text-slate-500">{t('usage.total', { unit })}</div>
            <div className="text-2xl font-semibold text-slate-900">
              {data ? data.total.toLocaleString() : t('shared.emDash')}
            </div>
          </div>

          {data?.total && filters.days > 1 ? (
            <div>
              <p className="m-0 mb-2 text-xs font-medium text-slate-600">{t('usage.perDay', { unit })}</p>
              <div className="h-[200px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.daily} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap={2}>
                    <CartesianGrid stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      tickLine={false}
                      axisLine={{ stroke: '#cbd5e1' }}
                      minTickGap={24}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      tickFormatter={(n) => n.toLocaleString()}
                      tickLine={false}
                      axisLine={false}
                      width={48}
                    />
                    <Tooltip content={<DayTooltip unit={unit} />} cursor={{ fill: '#f8fafc' }} />
                    <Bar
                      dataKey="count"
                      fill={BAR_FILL}
                      maxBarSize={24}
                      radius={filters.days > 90 ? 0 : [4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : null}

          <Table
            rowKey="target"
            loading={query.isLoading || stale}
            columns={columns}
            dataSource={data?.items ?? []}
            pagination={false}
            locale={{
              emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('usage.empty')} />,
            }}
            {...DASHBOARD_TABLE_PROPS}
          />
          {filters.days > 90 ? <p className="m-0 text-xs text-slate-500">{t('usage.devicesHint')}</p> : null}
        </div>
      </Card>
    </div>
  )
}
