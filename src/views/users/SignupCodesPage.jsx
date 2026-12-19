// View: «لم يصلهم رمز التحقق» — signups that never finished their SMS code, and whether any code
// reached the phone (owner, 2026-12-19) — GET /api/accounts/admin/signup-codes.
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Alert, Empty, Input, Segmented, Table, Tag } from 'antd'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { DASHBOARD_TABLE_PROPS } from '../../components/tables/tableDefaults.js'
import { queryKeys } from '../../query/queryKeys.js'
import { getSignupCodes } from '../../services/customerService.js'
import { parseInstant } from '../../utils/deliveryTime.js'
import {
  ALL_STATUSES,
  SIGNUP_PAGE_SIZE,
  SIGNUP_STATUSES,
  readSignupFilters,
  signupCodesParams,
  writeSignupFilters,
} from '../../utils/signupCodes.js'

const STATUS_COLOR = { not_delivered: 'red', waiting: 'blue', delivered: 'green', unknown: 'default' }

export function SignupCodesPage() {
  const { t } = useTranslation('pages')
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = useMemo(() => readSignupFilters(searchParams), [searchParams])
  const params = useMemo(() => signupCodesParams(filters), [filters])

  /** Any filter change goes back to page 1; only the pager keeps its page. */
  const update = (patch) =>
    setSearchParams(writeSignupFilters({ ...filters, page: 1, ...patch }), { replace: true })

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
    queryKey: queryKeys.signupCodes(params),
    queryFn: ({ signal }) => getSignupCodes(params, { signal }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  })
  const data = query.data

  const columns = [
    {
      title: t('adminUsers.colName'),
      key: 'name',
      render: (_, row) => (
        <div className="flex flex-col">
          <span>{row.name || t('signupCodes.noName')}</span>
          <span className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
            {row.userId ? <span className="tabular-nums">#{row.userId}</span> : t('signupCodes.noAccount')}
            {row.role && row.role !== 'CUSTOMER' ? (
              <Tag className="!m-0">{t(`adminUsers.role.${row.role}`, { defaultValue: row.role })}</Tag>
            ) : null}
          </span>
        </div>
      ),
    },
    {
      title: t('adminUsers.colPhone'),
      dataIndex: 'phone',
      render: (phone) => <bdi className="tabular-nums">{phone}</bdi>,
    },
    {
      title: t('adminUsers.colGovernorate'),
      dataIndex: 'governorate',
      render: (g) => g || t('shared.emDash'),
    },
    {
      title: t('shared.status'),
      dataIndex: 'status',
      render: (s) => <Tag color={STATUS_COLOR[s]}>{t(`signupCodes.status.${s}`)}</Tag>,
    },
    {
      title: t('signupCodes.codes'),
      key: 'codes',
      render: (_, row) => (
        <div className="flex flex-col tabular-nums">
          <span>{t('signupCodes.deliveredOf', { delivered: row.codesDelivered, sent: row.codesSent })}</span>
          {row.sendsRefused ? (
            <span className="text-xs text-red-600">{t('signupCodes.refused', { n: row.sendsRefused })}</span>
          ) : null}
        </div>
      ),
    },
    {
      title: t('signupCodes.lastAttempt'),
      dataIndex: 'lastAttemptAt',
      render: (v) => <span className="tabular-nums">{parseInstant(v)?.toLocaleString() ?? t('shared.emDash')}</span>,
    },
  ]

  return (
    <div className="space-y-6">
      {query.error ? (
        <Alert
          type="error"
          title={t('signupCodes.loadError')}
          description={query.error?.message}
          showIcon
          action={
            <Button type="button" variant="ghost" onClick={() => query.refetch()}>
              {t('shared.retry')}
            </Button>
          }
        />
      ) : null}

      <Card title={t('signupCodes.title')}>
        <div className="space-y-4">
          <p className="m-0 text-sm text-slate-600">{t('signupCodes.intro')}</p>

          <div className="flex flex-wrap items-center gap-3">
            <div className="max-w-full overflow-x-auto">
              <Segmented
                value={filters.status}
                onChange={(status) => update({ status })}
                options={[...SIGNUP_STATUSES, ALL_STATUSES].map((s) => ({
                  value: s,
                  label: `${s === ALL_STATUSES ? t('shared.all') : t(`signupCodes.status.${s}`)} (${(
                    data?.counts[s] ?? 0
                  ).toLocaleString()})`,
                }))}
              />
            </div>
            <Input
              allowClear
              className="sm:!max-w-xs"
              value={searchText}
              maxLength={100}
              placeholder={t('signupCodes.searchPlaceholder')}
              aria-label={t('signupCodes.searchPlaceholder')}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>

          {filters.status === 'unknown' ? (
            <p className="m-0 text-xs text-slate-500">{t('signupCodes.unknownHint')}</p>
          ) : null}

          <Table
            rowKey="phone"
            loading={query.isLoading || query.isPlaceholderData}
            columns={columns}
            dataSource={data?.items ?? []}
            locale={{
              emptyText: (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('signupCodes.empty')} />
              ),
            }}
            pagination={{
              current: filters.page,
              pageSize: SIGNUP_PAGE_SIZE,
              total: data?.total ?? 0,
              showSizeChanger: false,
              onChange: (page) => update({ page }),
            }}
            {...DASHBOARD_TABLE_PROPS}
          />
        </div>
      </Card>
    </div>
  )
}
