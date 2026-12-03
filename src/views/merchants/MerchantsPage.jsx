// View: «التجار» — the registry of every merchant (on Taswouk or a prospect), ADMIN only.
// The data lives in mj-demo; Taswouk's backend proxies it: GET /api/merchants/, /api/merchants/meta, …
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Empty, Input, Result, Select, Table, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { DASHBOARD_TABLE_PROPS } from '../../components/tables/tableDefaults.js'
import { useMerchantMeta, useMerchantsList } from '../../viewmodels/useMerchantsViewModel.js'
import { MERCHANT_PAGE_SIZE, merchantErrorKind, merchantErrorMessage } from '../../utils/merchants.js'
import { MerchantFormDrawer } from './MerchantFormDrawer.jsx'
import { MerchantDetailDrawer } from './MerchantDetailDrawer.jsx'
import { MERCHANT_STATUS_ACCENTS, MERCHANT_STATUS_COLORS } from './merchantStyles.js'

const EMPTY_FILTERS = { status: '', store_type: '', city: '', responsible: '' }

function StatusTile({ label, count, active, dot, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-lg border px-3 py-2 text-start transition-colors hover:bg-slate-50 ${
        active ? 'border-[#FF7D29] bg-orange-50 ring-2 ring-[#FF7D29]/30' : 'border-slate-200 bg-white'
      }`}
    >
      <div className="flex items-center gap-1.5 text-xs text-slate-500">
        <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${dot ?? 'bg-slate-800'}`} aria-hidden />
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{Number(count ?? 0).toLocaleString()}</div>
    </button>
  )
}

function FilterField({ label, children, className = '' }) {
  return (
    <label className={`flex flex-col gap-1 text-xs text-slate-500 ${className}`}>
      {label}
      {children}
    </label>
  )
}

export function MerchantsPage() {
  const { t } = useTranslation('pages')
  const choices = useMerchantMeta()
  const [searchText, setSearchText] = useState('')
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(MERCHANT_PAGE_SIZE)
  const [detailId, setDetailId] = useState(null)
  const [form, setForm] = useState({ open: false, merchant: null })

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(searchText.trim())
      setPage(1)
    }, 400)
    return () => clearTimeout(timer)
  }, [searchText])

  const list = useMerchantsList({ q, ...filters, page, page_size: pageSize })
  const errorKind = merchantErrorKind(list.error)
  const hasFilters = Boolean(q || Object.values(filters).some(Boolean))

  function setFilter(key, value) {
    setFilters((prev) => ({ ...prev, [key]: value ?? '' }))
    setPage(1)
  }

  const columns = [
    {
      title: t('merchants.fields.shop_name'),
      dataIndex: 'shop_name',
      render: (name, row) => (
        <button
          type="button"
          className="text-start font-medium text-[#FF7D29] hover:underline"
          onClick={(e) => {
            e.stopPropagation()
            setDetailId(row.id)
          }}
        >
          {name || '—'}
        </button>
      ),
    },
    { title: t('merchants.fields.merchant_name'), dataIndex: 'merchant_name', render: (v) => v || '—' },
    {
      title: t('merchants.fields.phones'),
      key: 'phones',
      render: (_, row) => {
        const phones = [row.phone, row.phone2].filter(Boolean)
        if (!phones.length) return '—'
        return (
          <div dir="ltr" className="flex flex-col text-end tabular-nums">
            {phones.map((p) => (
              <span key={p}>{p}</span>
            ))}
          </div>
        )
      },
    },
    {
      title: t('merchants.col.place'),
      key: 'place',
      render: (_, row) => [row.city, row.area].filter(Boolean).join(' · ') || '—',
    },
    {
      title: t('merchants.fields.store_type'),
      dataIndex: 'store_type',
      render: (v, row) => (v ? choices.label('store_type', v, row.store_type_label) : '—'),
    },
    {
      title: t('merchants.fields.status'),
      dataIndex: 'status',
      render: (v, row) => (
        <Tag color={MERCHANT_STATUS_COLORS[v]} className="!m-0">
          {choices.label('status', v, row.status_label)}
        </Tag>
      ),
    },
    { title: t('merchants.fields.responsible'), dataIndex: 'responsible', render: (v) => v || '—' },
    {
      title: t('merchants.col.lastContact'),
      dataIndex: 'last_contact_date',
      render: (v) => <span className="tabular-nums">{v || '—'}</span>,
    },
    {
      title: t('merchants.col.commission'),
      dataIndex: 'commission_percent',
      render: (v) => (v == null || v === '' ? '—' : <span className="tabular-nums">{Number(v)}%</span>),
    },
  ]

  const statusTiles = choices.options('status')

  return (
    <div className="space-y-6">
      <Card
        title={t('merchants.title')}
        actions={
          errorKind === 'not_configured' ? null : (
            <Button type="button" variant="primary" onClick={() => setForm({ open: true, merchant: null })}>
              <PlusOutlined className="me-1" />
              {t('merchants.newMerchant')}
            </Button>
          )
        }
      >
        <p className="mb-4 max-w-3xl text-sm text-slate-600">{t('merchants.intro')}</p>

        {errorKind === 'not_configured' ? (
          <Result
            status="warning"
            title={t('merchants.notConfiguredTitle')}
            subTitle={
              <div className="space-y-1">
                <p>{merchantErrorMessage(list.error, t('merchants.notConfiguredBody'))}</p>
                <p className="text-xs">{t('merchants.notConfiguredHint')}</p>
              </div>
            }
            extra={
              <Button type="button" variant="secondary" onClick={() => list.refetch()}>
                {t('shared.retry')}
              </Button>
            }
          />
        ) : errorKind === 'upstream' ? (
          <Result
            status="error"
            title={t('merchants.upstreamTitle')}
            subTitle={merchantErrorMessage(list.error, t('merchants.upstreamBody'))}
            extra={
              <Button type="button" variant="secondary" onClick={() => list.refetch()}>
                {t('shared.retry')}
              </Button>
            }
          />
        ) : (
          <div className="space-y-4">
            {list.error ? (
              <Alert
                type="error"
                showIcon
                title={t('merchants.loadError')}
                description={merchantErrorMessage(list.error)}
                action={
                  <Button type="button" variant="ghost" onClick={() => list.refetch()}>
                    {t('shared.retry')}
                  </Button>
                }
              />
            ) : null}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
              <StatusTile
                label={t('merchants.all')}
                count={list.statusCounts.total}
                active={!filters.status}
                onClick={() => setFilter('status', '')}
              />
              {statusTiles.map((s) => (
                <StatusTile
                  key={s.value}
                  label={s.label}
                  count={list.statusCounts[s.value]}
                  dot={MERCHANT_STATUS_ACCENTS[s.value]}
                  active={filters.status === s.value}
                  onClick={() => setFilter('status', filters.status === s.value ? '' : s.value)}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <FilterField label={t('merchants.search')} className="grow sm:max-w-xs">
                <Input.Search
                  allowClear
                  value={searchText}
                  maxLength={100}
                  placeholder={t('merchants.searchPlaceholder')}
                  onChange={(e) => setSearchText(e.target.value)}
                  onSearch={(v) => {
                    setSearchText(v)
                    setQ(v.trim())
                    setPage(1)
                  }}
                />
              </FilterField>
              <FilterField label={t('merchants.fields.status')}>
                <Select
                  className="w-40"
                  allowClear
                  placeholder={t('merchants.all')}
                  value={filters.status || undefined}
                  onChange={(v) => setFilter('status', v)}
                  options={statusTiles}
                />
              </FilterField>
              <FilterField label={t('merchants.fields.store_type')}>
                <Select
                  className="w-36"
                  allowClear
                  placeholder={t('merchants.all')}
                  value={filters.store_type || undefined}
                  onChange={(v) => setFilter('store_type', v)}
                  options={choices.options('store_type')}
                />
              </FilterField>
              <FilterField label={t('merchants.fields.city')}>
                <Select
                  className="w-40"
                  allowClear
                  showSearch
                  placeholder={t('merchants.all')}
                  value={filters.city || undefined}
                  onChange={(v) => setFilter('city', v)}
                  options={choices.cities.map((c) => ({ value: c, label: c }))}
                  notFoundContent={t('merchants.noChoices')}
                />
              </FilterField>
              <FilterField label={t('merchants.fields.responsible')}>
                <Select
                  className="w-40"
                  allowClear
                  showSearch
                  placeholder={t('merchants.all')}
                  value={filters.responsible || undefined}
                  onChange={(v) => setFilter('responsible', v)}
                  options={choices.responsibles.map((r) => ({ value: r, label: r }))}
                  notFoundContent={t('merchants.noChoices')}
                />
              </FilterField>
              {hasFilters ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setSearchText('')
                    setQ('')
                    setFilters(EMPTY_FILTERS)
                    setPage(1)
                  }}
                >
                  {t('merchants.clearFilters')}
                </Button>
              ) : null}
            </div>

            <Table
              rowKey={(row) => String(row.id)}
              loading={list.fetching}
              columns={columns}
              dataSource={list.items}
              onRow={(row) => ({ onClick: () => setDetailId(row.id), className: 'cursor-pointer' })}
              locale={{
                emptyText: (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={hasFilters ? t('merchants.emptyFiltered') : t('merchants.empty')}
                  />
                ),
              }}
              pagination={{
                current: page,
                pageSize,
                total: list.count,
                showSizeChanger: true,
                pageSizeOptions: ['25', '50', '100'],
                onChange: (nextPage, nextSize) => {
                  if (nextSize !== pageSize) {
                    setPageSize(nextSize)
                    setPage(1)
                  } else {
                    setPage(nextPage)
                  }
                },
                showTotal: (total) => t('merchants.paginationTotal', { count: total }),
              }}
              {...DASHBOARD_TABLE_PROPS}
            />
          </div>
        )}
      </Card>

      <MerchantDetailDrawer
        merchantId={detailId}
        choices={choices}
        onClose={() => setDetailId(null)}
        onEdit={(merchant) => setForm({ open: true, merchant })}
      />

      <MerchantFormDrawer
        open={form.open}
        merchant={form.merchant}
        choices={choices}
        onClose={() => setForm((prev) => ({ ...prev, open: false }))}
        onSaved={(saved) => {
          const wasCreate = !form.merchant
          setForm((prev) => ({ ...prev, open: false }))
          if (wasCreate && saved?.id != null) setDetailId(saved.id)
        }}
      />
    </div>
  )
}
