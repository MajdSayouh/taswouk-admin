// Dashboard section: the most ordered stores, each with its orders per status and full details.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Alert, Avatar, Button, Descriptions, Drawer, Empty, Select, Table, Tag } from 'antd'
import { ShopOutlined } from '@ant-design/icons'
import { Card } from '../ui/Card'
import { StoreOrdersTable } from '../stores/StoreOrdersTable.jsx'
import { formatDeliveryDuration } from '../orders/DeliveryTimeCell.jsx'
import { queryKeys } from '../../query/queryKeys.js'
import { getTopStores } from '../../services/topStoresService.js'
import { parseInstant } from '../../utils/deliveryTime.js'
import { resolvePublicMediaUrl } from '../../utils/mediaUrl.js'
import { STORE_ORDERS_KINDS } from '../../utils/storeOrders.js'
import {
  ORDER_STATUS_COLORS,
  ORDER_STATUS_KEYS,
  TOP_STORES_PERIODS,
  topStoreEditPath,
  topStoresPeriodParams,
} from '../../utils/topStores.js'

const LIMITS = [5, 10, 20, 50]

function typeLabel(store, t) {
  if (store.kind === 'external_shop') return t('dashboard.topStores.externalShop')
  return t(`stores.types.${store.storeType}`, { defaultValue: store.storeType })
}

function StoreLogo({ store, size }) {
  return (
    <Avatar
      shape="square"
      size={size}
      src={store.logo ? resolvePublicMediaUrl(store.logo) : undefined}
      icon={<ShopOutlined />}
      className="shrink-0"
    />
  )
}

/** One column per status, so a store's orders read across without opening it. */
function statusColumn(status, t) {
  return {
    title: t(`orders.status.${status}`),
    key: status,
    align: 'center',
    sorter: (a, b) => statusOf(a, status).count - statusOf(b, status).count,
    render: (_, store) => {
      const { count } = statusOf(store, status)
      if (count === 0) return <span className="text-slate-300 tabular-nums">0</span>
      return (
        <Tag color={ORDER_STATUS_COLORS[status]} className="!m-0 tabular-nums">
          {count.toLocaleString()}
        </Tag>
      )
    },
  }
}

function statusOf(store, status) {
  return store.statuses.find((s) => s.status === status)
}

function StoreDetails({ store, formatMoney, period }) {
  const { t } = useTranslation('pages')
  const dash = t('shared.emDash')
  const when = (value) => parseInstant(value)?.toLocaleString() ?? dash
  const day = (value) => parseInstant(value)?.toLocaleDateString() ?? dash
  const field = (key) => t(`dashboard.topStores.${key}`)
  const phone = (value) => (
    <a href={`tel:${value}`} dir="ltr">
      {value}
    </a>
  )

  const orderRows = [
    ['ordersCount', store.ordersCount.toLocaleString()],
    ['customersCount', store.customersCount.toLocaleString()],
    ['deliveredAmount', formatMoney(store.deliveredAmount)],
    ['avgDelivery', formatDeliveryDuration(store.avgDeliveryMinutes, t) ?? dash],
    ['firstOrder', when(store.firstOrderAt)],
    ['lastOrder', when(store.lastOrderAt)],
  ]
  // What the store's kind does not have (an outside shop has no owner) is left out.
  const storeRows = [
    ['id', `#${store.id}`],
    ['type', typeLabel(store, t)],
    ['owner', store.ownerName],
    ['ownerPhone', store.ownerPhone && phone(store.ownerPhone)],
    ['phone', store.phone && phone(store.phone)],
    ['servicePhone', store.servicePhone && phone(store.servicePhone)],
    ['governorate', store.governorate],
    [store.kind === 'external_shop' ? 'website' : 'address', store.address],
    [
      'contractPercent',
      store.contractPercent != null &&
        `${store.contractPercent}% · ${t(`stores.feeMode.${store.feeMode}Short`)}`,
    ],
    ['productsCount', store.productsCount != null && store.productsCount.toLocaleString()],
    ['rate', store.rate != null && store.rate > 0 && store.rate.toFixed(1)],
    ['joinedAt', day(store.joinedAt)],
  ].filter(([, value]) => value)
  const toItems = (rows) =>
    rows.map(([key, value]) => ({ key, label: field(key), children: value }))

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <StoreLogo store={store} size={56} />
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-slate-900">{store.name}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            <Tag className="!m-0">{typeLabel(store, t)}</Tag>
            <Tag className="!m-0" color={store.isActive ? 'green' : 'red'}>
              {field(store.isActive ? 'active' : 'inactive')}
            </Tag>
            {store.isVerified ? (
              <Tag className="!m-0" color="blue">
                {field('verified')}
              </Tag>
            ) : null}
          </div>
        </div>
      </div>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-slate-800">{field('byStatus')}</h3>
        <Table
          rowKey="status"
          size="small"
          pagination={false}
          dataSource={store.statuses}
          columns={[
            {
              title: field('status'),
              dataIndex: 'status',
              render: (s) => (
                <Tag color={ORDER_STATUS_COLORS[s]} className="!m-0">
                  {t(`orders.status.${s}`)}
                </Tag>
              ),
            },
            {
              title: field('count'),
              dataIndex: 'count',
              render: (n) => <span className="tabular-nums">{n.toLocaleString()}</span>,
            },
            {
              title: field('share'),
              dataIndex: 'percent',
              render: (p) => <span className="tabular-nums">{p}%</span>,
            },
            {
              title: field('amount'),
              dataIndex: 'amount',
              render: (n) => <span className="tabular-nums">{formatMoney(n)}</span>,
            },
          ]}
          summary={() => (
            <Table.Summary.Row className="font-semibold">
              <Table.Summary.Cell index={0}>{field('total')}</Table.Summary.Cell>
              <Table.Summary.Cell index={1}>{store.ordersCount.toLocaleString()}</Table.Summary.Cell>
              <Table.Summary.Cell index={2}>{store.ordersCount > 0 ? '100%' : '0%'}</Table.Summary.Cell>
              <Table.Summary.Cell index={3}>{formatMoney(store.totalAmount)}</Table.Summary.Cell>
            </Table.Summary.Row>
          )}
        />
        {store.unpricedOrders > 0 ? (
          <Alert
            className="!mt-3"
            type="warning"
            showIcon
            title={t('dashboard.topStores.unpriced', { count: store.unpricedOrders })}
          />
        ) : null}
      </section>

      <Descriptions
        className="!mt-6"
        title={field('ordersSection')}
        size="small"
        bordered
        column={1}
        items={toItems(orderRows)}
      />
      {STORE_ORDERS_KINDS.includes(store.kind) ? (
        <section className="!mt-6">
          <h3 className="mb-2 text-sm font-semibold text-slate-800">{t('stores.orders.title')}</h3>
          <StoreOrdersTable
            key={store.key}
            kind={store.kind}
            storeId={store.id}
            period={period}
          />
        </section>
      ) : null}
      <Descriptions
        className="!mt-6"
        title={field('storeSection')}
        size="small"
        bordered
        column={1}
        items={toItems(storeRows)}
      />
    </div>
  )
}

/** @param {{ formatMoney: (n: number) => string }} props */
export function TopStoresCard({ formatMoney }) {
  const { t } = useTranslation('pages')
  const [period, setPeriod] = useState('all')
  const [limit, setLimit] = useState(10)
  const [openKey, setOpenKey] = useState(/** @type {string | null} */ (null))

  const periodParams = topStoresPeriodParams(period)
  const params = { ...periodParams, limit }
  const query = useQuery({
    queryKey: queryKeys.orders.topStores(params),
    queryFn: ({ signal }) => getTopStores(params, { signal }),
  })
  const stores = query.data?.items ?? []
  // Looked up by key, so an open drawer follows a refetch.
  const selected = stores.find((s) => s.key === openKey) ?? null

  const columns = [
    { title: '#', dataIndex: 'rank', width: 48 },
    {
      title: t('dashboard.topStores.store'),
      key: 'store',
      render: (_, store) => (
        <div className="flex items-center gap-2">
          <StoreLogo store={store} size={36} />
          <div className="min-w-0">
            <p className="max-w-[220px] truncate font-medium text-slate-900">{store.name}</p>
            <p className="text-xs text-slate-500">
              {typeLabel(store, t)}
              {store.isActive ? null : (
                <span className="text-red-600"> · {t('dashboard.topStores.inactive')}</span>
              )}
            </p>
          </div>
        </div>
      ),
    },
    {
      title: t('dashboard.topStores.ordersCount'),
      dataIndex: 'ordersCount',
      align: 'center',
      sorter: (a, b) => a.ordersCount - b.ordersCount,
      render: (n) => (
        <span className="font-semibold tabular-nums text-[#FF7D29]">{n.toLocaleString()}</span>
      ),
    },
    ...ORDER_STATUS_KEYS.map((status) => statusColumn(status, t)),
    {
      title: '',
      key: 'actions',
      render: (_, store) => (
        <Button
          size="small"
          onClick={(e) => {
            e.stopPropagation()
            setOpenKey(store.key)
          }}
        >
          {t('dashboard.topStores.details')}
        </Button>
      ),
    },
  ]

  return (
    <Card
      title={t('dashboard.topStores.title')}
      actions={
        <>
          <Select
            size="small"
            className="min-w-32"
            aria-label={t('dashboard.topStores.period')}
            value={period}
            onChange={setPeriod}
            options={Object.keys(TOP_STORES_PERIODS).map((key) => ({
              value: key,
              label: t(`dashboard.topStores.periods.${key}`),
            }))}
          />
          <Select
            size="small"
            className="min-w-24"
            aria-label={t('dashboard.topStores.limit')}
            value={limit}
            onChange={setLimit}
            options={LIMITS.map((n) => ({
              value: n,
              label: t('dashboard.topStores.top', { n }),
            }))}
          />
        </>
      }
    >
      {query.error ? (
        <Alert
          type="error"
          showIcon
          title={t('dashboard.topStores.loadError')}
          description={query.error.message}
          action={
            <Button size="small" onClick={() => query.refetch()}>
              {t('shared.retry')}
            </Button>
          }
        />
      ) : (
        <>
          <p className="mb-3 text-xs text-slate-500">
            {t('dashboard.topStores.hint')}
            {query.data
              ? ` ${t('dashboard.topStores.summary', {
                  orders: query.data.ordersCount.toLocaleString(),
                  stores: query.data.storesCount.toLocaleString(),
                })}`
              : null}
          </p>
          <Table
            rowKey="key"
            size="small"
            scroll={{ x: 'max-content' }}
            loading={query.isFetching}
            pagination={false}
            columns={columns}
            dataSource={stores}
            onRow={(store) => ({ onClick: () => setOpenKey(store.key), className: 'cursor-pointer' })}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={t('dashboard.topStores.empty')}
                />
              ),
            }}
          />
        </>
      )}

      <Drawer
        title={t('dashboard.topStores.detailsTitle', {
          period: t(`dashboard.topStores.periods.${period}`),
        })}
        open={selected != null}
        onClose={() => setOpenKey(null)}
        width={640}
        destroyOnHidden
        extra={
          selected ? (
            <Link to={topStoreEditPath(selected)} className="text-sm font-medium text-[#FF7D29]">
              {t('dashboard.topStores.openStore')}
            </Link>
          ) : null
        }
      >
        {selected ? (
          <StoreDetails store={selected} formatMoney={formatMoney} period={periodParams} />
        ) : null}
      </Drawer>
    </Card>
  )
}
