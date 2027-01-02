// «مطالبة بالمنتج» (owner, 2027-01-01): what customers asked us to add after a search that found
// nothing, in their own words — GET /api/product-requests.
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Empty, Input, Segmented, Table, Tag, message } from 'antd'
import { SearchOutlined } from '@ant-design/icons'
import { Card } from '../../components/ui/Card'
import { CustomerLink } from '../../components/customers/CustomerLink.jsx'
import { DASHBOARD_TABLE_PROPS, buildDashboardPagination } from '../../components/tables/tableDefaults.js'
import {
  useProductRequests,
  useSetProductRequestStatus,
} from '../../viewmodels/useProductRequestsViewModel.js'
import { parseInstant } from '../../utils/deliveryTime.js'
import { PRODUCT_REQUEST_COLORS, PRODUCT_REQUEST_STATUSES } from '../../utils/productRequests.js'

const ALL = 'all'
const SEARCH_DELAY_MS = 350

export function ProductRequestsPage() {
  const { t } = useTranslation('pages')
  const [status, setStatus] = useState('new')
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(typed)
      setPage(1)
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [typed])

  const query = useProductRequests({ status, search, page, pageSize })
  const change = useSetProductRequestStatus()
  const items = query.data?.items ?? []
  const count = query.data?.count ?? 0

  async function mark(row, next) {
    try {
      await change.mutateAsync({ id: row.id, status: next })
      // It leaves the list shown: do not stay on a page that just emptied.
      if (status !== ALL && items.length === 1 && page > 1) setPage(page - 1)
      message.success(t('productRequests.saved'))
    } catch (error) {
      message.error(error?.message)
    }
  }

  const columns = [
    {
      title: t('productRequests.text'),
      dataIndex: 'text',
      render: (text, row) => (
        <div className="max-w-md">
          <p className="whitespace-pre-line break-words font-medium text-slate-900" dir="auto">
            {text}
          </p>
          {row.searchQuery ? (
            <p className="text-xs text-slate-500">
              {t('productRequests.searched')} <bdi>{row.searchQuery}</bdi>
            </p>
          ) : null}
        </div>
      ),
    },
    {
      title: t('productRequests.customer'),
      dataIndex: 'customerName',
      render: (name, row) => <CustomerLink id={row.customerId} name={name} />,
    },
    {
      title: t('productRequests.phone'),
      dataIndex: 'phone',
      render: (phone) =>
        phone ? (
          <a href={`tel:${phone}`} dir="ltr">
            {phone}
          </a>
        ) : (
          t('shared.emDash')
        ),
    },
    {
      title: t('productRequests.date'),
      dataIndex: 'createdAt',
      render: (at) => parseInstant(at)?.toLocaleString() ?? t('shared.emDash'),
    },
    {
      title: t('shared.status'),
      dataIndex: 'status',
      render: (value, row) => (
        <div>
          <Tag color={PRODUCT_REQUEST_COLORS[value]} className="!m-0">
            {t(`productRequests.statuses.${value}`)}
          </Tag>
          {row.handledBy ? <p className="mt-1 text-xs text-slate-500">{row.handledBy}</p> : null}
        </div>
      ),
    },
    {
      title: t('shared.actions'),
      key: 'actions',
      render: (_, row) => (
        <div className="flex flex-wrap gap-2">
          {PRODUCT_REQUEST_STATUSES.filter((next) => next !== row.status).map((next) =>
            // From one answer straight to the other is not offered: take it back first.
            row.status !== 'new' && next !== 'new' ? null : (
              <Button
                key={next}
                size="small"
                type={next === 'added' ? 'primary' : 'default'}
                disabled={change.isPending}
                onClick={() => mark(row, next)}
              >
                {t(`productRequests.mark.${next}`)}
              </Button>
            ),
          )}
        </div>
      ),
    },
  ]

  return (
    <Card title={t('productRequests.title')}>
      <p className="mb-4 max-w-3xl text-sm text-slate-600">{t('productRequests.intro')}</p>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented
          value={status}
          onChange={(value) => {
            setStatus(String(value))
            setPage(1)
          }}
          options={[...PRODUCT_REQUEST_STATUSES, ALL].map((value) => ({
            value,
            label: t(`productRequests.statuses.${value}`),
          }))}
        />
        <Input
          allowClear
          prefix={<SearchOutlined />}
          className="!w-72 max-w-full"
          placeholder={t('productRequests.search')}
          value={typed}
          maxLength={200}
          onChange={(e) => setTyped(e.target.value)}
        />
      </div>
      {query.isError ? (
        <Alert
          type="error"
          showIcon
          className="!mb-4"
          title={t('productRequests.loadError')}
          description={query.error?.message}
          action={
            <Button size="small" onClick={() => query.refetch()}>
              {t('shared.retry')}
            </Button>
          }
        />
      ) : null}
      <Table
        {...DASHBOARD_TABLE_PROPS}
        rowKey="id"
        loading={query.isFetching}
        columns={columns}
        dataSource={items}
        locale={{ emptyText: <Empty description={t('productRequests.empty')} /> }}
        pagination={buildDashboardPagination({
          page,
          pageSize,
          total: count,
          onChange: (nextPage, nextSize) => {
            setPage(nextSize !== pageSize ? 1 : nextPage)
            setPageSize(nextSize)
          },
          showTotal: (total) => t('productRequests.total', { total }),
        })}
      />
    </Card>
  )
}
