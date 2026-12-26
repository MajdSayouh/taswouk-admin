import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Alert, Button, Empty, Table, Tag } from 'antd'
import { queryKeys } from '../../query/queryKeys.js'
import { getStoreOrders } from '../../services/storeOrdersService.js'
import { parseInstant } from '../../utils/deliveryTime.js'
import { storeOrderPath } from '../../utils/storeOrders.js'
import { ORDER_STATUS_COLORS } from '../../utils/topStores.js'
import { Card } from '../ui/Card'

const DEFAULT_PAGE_SIZE = 10

/**
 * How many orders a store was placed, and each one with its date, newest first. Cancelled ones are
 * there too. Admin-only on the backend.
 *
 * @param {{
 *   kind: 'store' | 'external_shop'
 *   storeId: number | string
 *   period?: { date_from?: string; date_to?: string }
 * }} props
 */
export function StoreOrdersTable({ kind, storeId, period = {} }) {
  const { t } = useTranslation('pages')
  const [paging, setPaging] = useState({ page: 1, page_size: DEFAULT_PAGE_SIZE })
  const params = { ...period, ...paging }
  const query = useQuery({
    queryKey: queryKeys.orders.ofStore(kind, storeId, params),
    queryFn: ({ signal }) => getStoreOrders(kind, storeId, params, { signal }),
    placeholderData: keepPreviousData,
  })
  const dash = t('shared.emDash')
  const when = (value) => (
    <span className="whitespace-nowrap tabular-nums">{parseInstant(value)?.toLocaleString() ?? dash}</span>
  )

  if (query.error) {
    return (
      <Alert
        type="error"
        showIcon
        title={t('stores.orders.loadError')}
        description={query.error.message}
        action={
          <Button size="small" onClick={() => query.refetch()}>
            {t('shared.retry')}
          </Button>
        }
      />
    )
  }

  return (
    <>
      <p className="mb-3 text-sm text-slate-700">
        {t('stores.orders.count')}{' '}
        <strong className="tabular-nums text-[#FF7D29]">
          {query.data ? query.data.count.toLocaleString() : dash}
        </strong>
        <span className="ms-2 text-xs text-slate-500">{t('stores.orders.hint')}</span>
      </p>
      <Table
        rowKey="id"
        size="small"
        scroll={{ x: 'max-content' }}
        loading={query.isFetching}
        dataSource={query.data?.items ?? []}
        pagination={{
          current: paging.page,
          pageSize: paging.page_size,
          total: query.data?.count ?? 0,
          pageSizeOptions: [10, 20, 50],
          showSizeChanger: true,
          hideOnSinglePage: (query.data?.count ?? 0) <= DEFAULT_PAGE_SIZE,
          onChange: (page, pageSize) =>
            setPaging((prev) => ({
              page: pageSize === prev.page_size ? page : 1,
              page_size: pageSize,
            })),
        }}
        columns={[
          {
            title: t('stores.orders.order'),
            key: 'number',
            render: (_, order) => (
              <Link to={storeOrderPath(order)} className="font-medium text-[#FF7D29]">
                <bdi dir="ltr">#{order.number}</bdi>
              </Link>
            ),
          },
          { title: t('stores.orders.date'), dataIndex: 'createdAt', render: when },
          {
            title: t('stores.orders.customer'),
            dataIndex: 'customerName',
            render: (name) => name || dash,
          },
          {
            title: t('stores.orders.status'),
            dataIndex: 'status',
            render: (status) => (
              <Tag color={ORDER_STATUS_COLORS[status]} className="!m-0">
                {t(`orders.status.${status}`, { defaultValue: status })}
              </Tag>
            ),
          },
          { title: t('stores.orders.deliveredAt'), dataIndex: 'deliveredAt', render: when },
          {
            title: t('stores.orders.amount'),
            dataIndex: 'amount',
            render: (amount) => (
              <span className="whitespace-nowrap tabular-nums">
                {t('dashboard.currency', {
                  amount: amount.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  }),
                })}
              </span>
            ),
          },
        ]}
        locale={{
          emptyText: (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('stores.orders.empty')} />
          ),
        }}
      />
    </>
  )
}

/** @param {{ kind: 'store' | 'external_shop', storeId: number | string }} props */
export function StoreOrdersCard({ kind, storeId }) {
  const { t } = useTranslation('pages')
  return (
    <Card title={t('stores.orders.title')}>
      {/* Another store starts from its first page. */}
      <StoreOrdersTable key={`${kind}-${storeId}`} kind={kind} storeId={storeId} />
    </Card>
  )
}
