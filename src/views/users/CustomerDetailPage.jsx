// View: one customer — contact, when they joined, their orders by status, the stores they ordered
// from — GET /api/customers/{id}. Every customer name in the dashboard links here.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert, Avatar, Descriptions, Empty, Segmented, Skeleton, Table, Tag } from 'antd'
import { ArrowLeftOutlined, ArrowRightOutlined, ShopOutlined, UserOutlined, WalletOutlined } from '@ant-design/icons'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { ExternalOrderTag } from '../../components/orders/ExternalOrderTag.jsx'
import { OrderDetailDrawer } from '../../components/orders/OrderDetailDrawer.jsx'
import { queryKeys } from '../../query/queryKeys.js'
import { getCustomerProfile } from '../../services/customerService.js'
import { customerPath } from '../../utils/customerProfile.js'
import { customerWalletPath } from '../../utils/customerWallet.js'
import { parseInstant } from '../../utils/deliveryTime.js'
import { formatSyp } from '../../utils/externalOrder.js'
import { resolvePublicMediaUrl } from '../../utils/mediaUrl.js'
import { ORDER_STATUS_COLORS, topStoreEditPath } from '../../utils/topStores.js'

const BUCKETS = ['all', 'delivered', 'open', 'cancelled']

const when = (value) => parseInstant(value)?.toLocaleString() ?? '—'
const day = (value) => parseInstant(value)?.toLocaleDateString() ?? '—'
const byTime = (a, b) => (parseInstant(a)?.getTime() ?? 0) - (parseInstant(b)?.getTime() ?? 0)

function StatusTag({ status, children }) {
  const { t } = useTranslation('pages')
  return (
    <Tag color={ORDER_STATUS_COLORS[status]} className="!m-0 tabular-nums">
      {children ?? t(`orders.status.${status}`, { defaultValue: status })}
    </Tag>
  )
}

function ContactCard({ customer }) {
  const { t } = useTranslation('pages')
  const rows = [
    ['id', `#${customer.id}`],
    [
      'phone',
      customer.phone ? (
        <a href={`tel:${customer.phone}`} dir="ltr">
          {customer.phone}
        </a>
      ) : null,
    ],
    [
      'email',
      customer.email ? (
        <a href={`mailto:${customer.email}`} dir="ltr">
          {customer.email}
        </a>
      ) : null,
    ],
    ['governorate', customer.governorate],
    [
      'addresses',
      customer.addresses.length > 0 ? (
        <ul className="m-0 list-none space-y-1 p-0">
          {customer.addresses.map((address) => (
            <li key={address} dir="auto">
              {address}
            </li>
          ))}
        </ul>
      ) : null,
    ],
    ['joinedAt', day(customer.joinedAt)],
    ['firstOrder', when(customer.firstOrderAt)],
    ['lastOrder', when(customer.lastOrderAt)],
  ]
  return (
    <Card title={t('customer.contact')}>
      <Descriptions
        size="small"
        bordered
        column={1}
        items={rows.map(([key, value]) => ({
          key,
          label: t(`customer.${key}`),
          children: value || t('shared.emDash'),
        }))}
      />
    </Card>
  )
}

function StatusesCard({ customer }) {
  const { t } = useTranslation('pages')
  return (
    <Card title={t('customer.byStatus')}>
      <Table
        rowKey="status"
        size="small"
        pagination={false}
        dataSource={customer.statuses}
        columns={[
          {
            title: t('shared.status'),
            dataIndex: 'status',
            render: (status) => <StatusTag status={status} />,
          },
          {
            title: t('customer.count'),
            dataIndex: 'count',
            render: (n) => <span className="tabular-nums">{n.toLocaleString()}</span>,
          },
          {
            title: t('customer.share'),
            dataIndex: 'percent',
            render: (p) => <span className="tabular-nums">{p}%</span>,
          },
          {
            title: t('customer.amount'),
            dataIndex: 'amount',
            render: (n) => <span className="tabular-nums">{formatSyp(n)}</span>,
          },
        ]}
      />
    </Card>
  )
}

function StoreName({ store }) {
  const { t } = useTranslation('pages')
  const name =
    store.name ||
    (store.kind === 'external_unknown' ? t('customer.deletedExternalShop') : `#${store.id}`)
  const path = topStoreEditPath(store)
  const type = store.kind.startsWith('external')
    ? t('dashboard.topStores.externalShop')
    : t(`stores.types.${store.storeType}`, { defaultValue: store.storeType })
  return (
    <div className="flex items-center gap-2">
      <Avatar
        shape="square"
        size={36}
        src={store.logo ? resolvePublicMediaUrl(store.logo) : undefined}
        icon={<ShopOutlined />}
        className="shrink-0"
      />
      <div className="min-w-0">
        {path ? (
          <Link to={path} className="font-medium text-slate-900 hover:text-[#FF7D29]">
            {name}
          </Link>
        ) : (
          <span className="font-medium text-slate-900">{name}</span>
        )}
        <p className="text-xs text-slate-500">{type}</p>
      </div>
    </div>
  )
}

function StoresCard({ stores }) {
  const { t } = useTranslation('pages')
  const countColumn = (key, status) => ({
    title: t(`customer.${key}`),
    dataIndex: `${key}Count`,
    align: 'center',
    sorter: (a, b) => a[`${key}Count`] - b[`${key}Count`],
    render: (n) =>
      n === 0 ? (
        <span className="text-slate-300 tabular-nums">0</span>
      ) : (
        <StatusTag status={status}>{n.toLocaleString()}</StatusTag>
      ),
  })
  return (
    <Card title={t('customer.storesTitle', { count: stores.length })}>
      <Table
        rowKey="key"
        size="small"
        scroll={{ x: 'max-content' }}
        pagination={stores.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
        dataSource={stores}
        columns={[
          {
            title: t('customer.store'),
            key: 'store',
            render: (_, store) => <StoreName store={store} />,
          },
          {
            title: t('customer.ordersCount'),
            dataIndex: 'ordersCount',
            align: 'center',
            sorter: (a, b) => a.ordersCount - b.ordersCount,
            render: (n) => (
              <span className="font-semibold tabular-nums text-[#FF7D29]">{n.toLocaleString()}</span>
            ),
          },
          countColumn('delivered', 'delivered'),
          countColumn('open', 'pending'),
          countColumn('cancelled', 'cancelled'),
          {
            title: t('customer.deliveredAmount'),
            dataIndex: 'deliveredAmount',
            sorter: (a, b) => a.deliveredAmount - b.deliveredAmount,
            render: (n) => <span className="tabular-nums">{formatSyp(n)}</span>,
          },
          {
            title: t('customer.lastOrder'),
            dataIndex: 'lastOrderAt',
            sorter: (a, b) => byTime(a.lastOrderAt, b.lastOrderAt),
            render: when,
          },
        ]}
        locale={{
          emptyText: (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('customer.noOrders')} />
          ),
        }}
      />
    </Card>
  )
}

function OrdersCard({ customer, bucket, onBucketChange, onOpen }) {
  const { t } = useTranslation('pages')
  const counts = {
    all: customer.ordersCount,
    delivered: customer.deliveredCount,
    open: customer.openCount,
    cancelled: customer.cancelledCount,
  }
  const rows =
    bucket === 'all' ? customer.orders : customer.orders.filter((o) => o.bucket === bucket)
  return (
    <Card title={t('customer.ordersTitle')}>
      <div className="mb-3 max-w-full overflow-x-auto">
        <Segmented
          value={bucket}
          onChange={onBucketChange}
          options={BUCKETS.map((key) => ({
            value: key,
            label: `${t(`customer.${key}`)} (${counts[key].toLocaleString()})`,
          }))}
        />
      </div>
      <Table
        // Another filter starts again from its first page.
        key={bucket}
        rowKey="key"
        size="small"
        scroll={{ x: 'max-content' }}
        pagination={rows.length > 20 ? { pageSize: 20, showSizeChanger: false } : false}
        dataSource={rows}
        onRow={(order) => ({ onClick: () => onOpen(order), className: 'cursor-pointer' })}
        columns={[
          {
            title: t('orders.colOrder'),
            dataIndex: 'number',
            render: (number, order) => (
              <span className="inline-flex items-center gap-2">
                <button
                  type="button"
                  className="cursor-pointer font-medium text-[#FF7D29] hover:underline"
                  dir="ltr"
                  onClick={(e) => {
                    e.stopPropagation()
                    onOpen(order)
                  }}
                >
                  {number}
                </button>
                {order.isExternal ? <ExternalOrderTag /> : null}
              </span>
            ),
          },
          {
            title: t('customer.store'),
            dataIndex: 'stores',
            render: (stores) =>
              stores.map((name) => name || t('customer.deletedExternalShop')).join('، '),
          },
          {
            title: t('orders.colStatus'),
            dataIndex: 'status',
            render: (status) => <StatusTag status={status} />,
          },
          {
            title: t('orders.colValue'),
            dataIndex: 'total',
            sorter: (a, b) => a.total - b.total,
            // An outside order has no price until its purchase batch is entered.
            render: (total, order) =>
              order.isExternal && total === 0 ? (
                <span className="text-slate-400">{t('customer.unpriced')}</span>
              ) : (
                <span className="tabular-nums">
                  {formatSyp(total)}
                  {order.cash != null ? (
                    <span className="block text-xs text-slate-500">
                      {t('orders.cashPart')} {formatSyp(order.cash)}
                    </span>
                  ) : null}
                </span>
              ),
          },
          {
            title: t('customer.orderedAt'),
            dataIndex: 'createdAt',
            sorter: (a, b) => byTime(a.createdAt, b.createdAt),
            render: when,
          },
          { title: t('orders.colDeliveredAt'), dataIndex: 'deliveredAt', render: when },
        ]}
        locale={{
          emptyText: (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('customer.noOrders')} />
          ),
        }}
      />
    </Card>
  )
}

function Kpi({ label, value, tone, className = '' }) {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm shadow-slate-200/60 ${className}`}
    >
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  )
}

/** «رصيد العميل» (owner, 2026-12-15): the Taswouk wallet now, linked to where it came from. */
function WalletKpi({ customer }) {
  const { t } = useTranslation('pages')
  const path = customerWalletPath(customer.id)
  return (
    <Link
      to={path ?? '#'}
      title={t('customer.walletOpen')}
      className="group block rounded-xl border border-orange-200 bg-orange-50/60 px-4 py-3 shadow-sm shadow-slate-200/60 transition hover:border-[#FF7D29] hover:bg-orange-50"
    >
      <p className="flex items-center gap-1.5 text-xs text-slate-600">
        <WalletOutlined />
        {t('customer.walletBalance')}
      </p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-[#FF7D29]">
        {customer.walletBalance == null ? t('shared.emDash') : formatSyp(customer.walletBalance)}
      </p>
      <p className="mt-0.5 text-xs text-[#FF7D29] group-hover:underline">{t('customer.walletOpen')}</p>
    </Link>
  )
}

function CustomerDetail({ id }) {
  const { t, i18n } = useTranslation('pages')
  const navigate = useNavigate()
  const [bucket, setBucket] = useState('all')
  const [openOrder, setOpenOrder] = useState(/** @type {any} */ (null))
  const valid = customerPath(id) != null

  const query = useQuery({
    queryKey: queryKeys.orders.customer(id),
    queryFn: ({ signal }) => getCustomerProfile(id, { signal }),
    enabled: valid,
    // Reached from an order someone may have just moved on.
    refetchOnMount: 'always',
    retry: (failures, err) => err?.status !== 404 && failures < 1,
  })
  const customer = query.data
  const BackIcon = i18n.dir() === 'rtl' ? ArrowRightOutlined : ArrowLeftOutlined

  function goBack() {
    // Opened in a tab of its own: nothing to go back to.
    if (window.history.state?.idx > 0) navigate(-1)
    else navigate('/users/customers')
  }

  const header = (
    <Button type="button" variant="secondary" onClick={goBack}>
      <BackIcon className="me-2" />
      {t('shared.back')}
    </Button>
  )

  if (!valid || (query.isError && query.error?.status === 404)) {
    return (
      <div className="space-y-6">
        {header}
        <Alert type="warning" showIcon title={t('customer.notFound')} />
      </div>
    )
  }
  if (query.isError && !customer) {
    return (
      <div className="space-y-6">
        {header}
        <Alert
          type="error"
          showIcon
          title={t('customer.loadError')}
          description={query.error?.message}
          action={
            <Button type="button" variant="ghost" onClick={() => query.refetch()}>
              {t('shared.retry')}
            </Button>
          }
        />
      </div>
    )
  }
  if (!customer) {
    return (
      <div className="space-y-6">
        {header}
        <Skeleton active paragraph={{ rows: 10 }} />
      </div>
    )
  }

  const name = customer.name || t('customer.unnamed', { id: customer.id })
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar size={56} icon={<UserOutlined />} className="shrink-0" />
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-slate-900">
              <bdi>{name}</bdi>
            </h2>
            <div className="mt-1 flex flex-wrap gap-1">
              {customer.isDeleted ? (
                <Tag color="red" className="!m-0">
                  {t('customer.deleted')}
                </Tag>
              ) : (
                <Tag color={customer.isActive ? 'green' : undefined} className="!m-0">
                  {t(customer.isActive ? 'shared.active' : 'shared.inactive')}
                </Tag>
              )}
              {customer.isVerified ? (
                <Tag color="blue" className="!m-0">
                  {t('adminUsers.colVerified')}
                </Tag>
              ) : null}
              {customer.role && customer.role !== 'CUSTOMER' ? (
                <Tag className="!m-0">
                  {t(`customer.accountRole.${customer.role}`, { defaultValue: customer.role })}
                </Tag>
              ) : null}
            </div>
          </div>
        </div>
        {header}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi
          label={t('customer.ordersCount')}
          value={customer.ordersCount.toLocaleString()}
          tone="text-slate-900"
        />
        <Kpi
          label={t('customer.delivered')}
          value={customer.deliveredCount.toLocaleString()}
          tone="text-green-600"
        />
        <Kpi
          label={t('customer.open')}
          value={customer.openCount.toLocaleString()}
          tone="text-amber-600"
        />
        <Kpi
          label={t('customer.cancelled')}
          value={customer.cancelledCount.toLocaleString()}
          tone="text-red-600"
        />
        <Kpi
          label={t('customer.deliveredAmount')}
          value={formatSyp(customer.deliveredAmount)}
          tone="text-slate-900"
        />
        <WalletKpi customer={customer} />
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <ContactCard customer={customer} />
        <StatusesCard customer={customer} />
      </div>
      <StoresCard stores={customer.stores} />
      <OrdersCard
        customer={customer}
        bucket={bucket}
        onBucketChange={setBucket}
        onOpen={setOpenOrder}
      />

      <OrderDetailDrawer
        open={Boolean(openOrder)}
        orderId={openOrder ? String(openOrder.id) : null}
        previewRecord={
          openOrder ? { orderType: openOrder.orderType, customerPhone: customer.phone } : null
        }
        onClose={() => setOpenOrder(null)}
      />
    </div>
  )
}

export function CustomerDetailPage() {
  const { id = '' } = useParams()
  // Keyed, so another customer starts with no filter and no open order.
  return <CustomerDetail key={id} id={id} />
}
