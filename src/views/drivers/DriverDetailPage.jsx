// View: one delivery worker — their details and every order they delivered since the account was
// created (owner, 2026-12-21) — GET /api/delivery/drivers/{id}/profile.
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { Alert, Avatar, DatePicker, Descriptions, Empty, Input, Skeleton, Table, Tag } from 'antd'
import { ArrowLeftOutlined, ArrowRightOutlined, CarOutlined, SearchOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { CustomerLink } from '../../components/customers/CustomerLink.jsx'
import { DriverDocumentsCard } from '../../components/drivers/DriverDocumentsCard.jsx'
import { DriverInfoModal } from '../../components/drivers/DriverInfoModal.jsx'
import { DeliveryTimeCell } from '../../components/orders/DeliveryTimeCell.jsx'
import { DeliveryRatingStars } from '../../components/orders/DeliveryRatingStars.jsx'
import { ExternalOrderTag } from '../../components/orders/ExternalOrderTag.jsx'
import { OrderDetailDrawer } from '../../components/orders/OrderDetailDrawer.jsx'
import { queryKeys } from '../../query/queryKeys.js'
import { getDriverProfile } from '../../services/deliveryTrackingService.js'
import { DOCUMENT_STATUS_COLORS } from '../../utils/driverDocuments.js'
import { deliveredAtSortValue, parseInstant } from '../../utils/deliveryTime.js'
import {
  deliveredThisMonth,
  deliveriesTotal,
  driverPath,
  filterDeliveries,
} from '../../utils/driverProfile.js'
import { formatSyp } from '../../utils/externalOrder.js'

const RATINGS_STEP = 5

const when = (value) => parseInstant(value)?.toLocaleString() ?? '—'
const day = (value) => parseInstant(value)?.toLocaleDateString() ?? '—'
const time = (value) => parseInstant(value)?.getTime() ?? 0

function Kpi({ label, value, tone }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm shadow-slate-200/60">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  )
}

function InfoCard({ driver }) {
  const { t } = useTranslation('pages')
  const [editing, setEditing] = useState(false)
  const rows = [
    ['id', `#${driver.id}`],
    ['firstName', driver.firstName ? <bdi>{driver.firstName}</bdi> : null],
    ['lastName', driver.lastName ? <bdi>{driver.lastName}</bdi> : null],
    [
      'phone',
      driver.phone ? (
        <a href={`tel:${driver.phone}`} dir="ltr">
          {driver.phone}
        </a>
      ) : null,
    ],
    [
      'email',
      driver.email ? (
        <a href={`mailto:${driver.email}`} dir="ltr">
          {driver.email}
        </a>
      ) : null,
    ],
    ['governorate', driver.governorate],
    ['residence', driver.residence ? <bdi>{driver.residence}</bdi> : null],
    ['vehicle', driver.vehicleType],
    ['vehicleNumber', driver.vehicleNumber ? <bdi>{driver.vehicleNumber}</bdi> : null],
    [
      'documentsStatus',
      <Tag key="documents" color={DOCUMENT_STATUS_COLORS[driver.documentsStatus]} className="!m-0">
        {t(`driver.documents.status.${driver.documentsStatus}`)}
      </Tag>,
    ],
    ['license', driver.licenseNumber ? <span dir="ltr">{driver.licenseNumber}</span> : null],
    ['joinedAt', day(driver.joinedAt)],
    ['lastSeen', when(driver.lastSeenAt)],
    ['firstDelivery', when(driver.firstDeliveryAt)],
    ['lastDelivery', when(driver.lastDeliveryAt)],
  ]
  return (
    <Card
      title={t('driver.info')}
      actions={
        driver.isDeleted ? null : (
          <Button type="button" variant="secondary" onClick={() => setEditing(true)}>
            {t('driver.editInfo')}
          </Button>
        )
      }
    >
      <Descriptions
        size="small"
        bordered
        column={{ xs: 1, lg: 2 }}
        items={rows.map(([key, value]) => ({
          key,
          label: t(`driver.${key}`),
          children: value || t('shared.emDash'),
        }))}
      />
      {editing ? <DriverInfoModal driver={driver} onClose={() => setEditing(false)} /> : null}
    </Card>
  )
}

/** «سرعة التوصيل» (owner, 2027-01-01), pickup to door: the average, and how many were that fast. */
function SpeedCard({ driver }) {
  const { t } = useTranslation('pages')
  const { speed } = driver
  const count = (key) => (speed ? speed[key].toLocaleString() : t('shared.emDash'))
  return (
    <Card title={t('driver.speedTitle')}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label={t('driver.avgDeliveryMinutes')}
          value={
            driver.avgDeliveryMinutes == null
              ? t('shared.emDash')
              : t('driver.minutes', { count: driver.avgDeliveryMinutes })
          }
          tone="text-slate-900"
        />
        <Kpi label={t('driver.within2')} value={count('within2')} tone="text-green-600" />
        <Kpi label={t('driver.within3')} value={count('within3')} tone="text-green-600" />
        <Kpi label={t('driver.under15')} value={count('under15')} tone="text-green-600" />
      </div>
      {speed ? (
        <p className="mt-3 text-xs text-slate-500">
          {t('driver.speedHint', {
            timed: speed.timed.toLocaleString(),
            total: driver.deliveredCount.toLocaleString(),
          })}
        </p>
      ) : null}
    </Card>
  )
}

/** «تقييم التوصيل»: the latest first, a few at a time; a tap on the number opens the order. */
function RatingsCard({ ratings, onOpen }) {
  const { t } = useTranslation('pages')
  const [shown, setShown] = useState(RATINGS_STEP)

  return (
    <Card title={t('driver.ratingsTitle')}>
      {ratings.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('driver.noRatings')} />
      ) : (
        <ul className="divide-y divide-slate-100">
          {ratings.slice(0, shown).map((row) => (
            <li key={row.key} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <DeliveryRatingStars rating={row.rating} comment={row.comment} />
              <span className="inline-flex items-center gap-3 text-sm text-slate-500">
                <button
                  type="button"
                  className="cursor-pointer font-medium text-[#FF7D29] hover:underline"
                  dir="ltr"
                  onClick={() => onOpen(row)}
                >
                  {row.number}
                </button>
                {when(row.ratedAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {ratings.length > shown ? (
        <Button type="button" variant="ghost" onClick={() => setShown((n) => n + RATINGS_STEP)}>
          {t('driver.moreRatings')}
        </Button>
      ) : null}
    </Card>
  )
}

function DeliveriesCard({ orders, onOpen }) {
  const { t } = useTranslation('pages')
  const [search, setSearch] = useState('')
  const [range, setRange] = useState(/** @type {any} */ (null))
  const [page, setPage] = useState(1)

  const rows = useMemo(
    () =>
      filterDeliveries(orders, {
        search,
        from: range?.[0]?.startOf('day').toDate() ?? null,
        to: range?.[1]?.endOf('day').toDate() ?? null,
      }),
    [orders, search, range],
  )

  return (
    <Card title={t('driver.ordersTitle')}>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder={t('driver.searchPlaceholder')}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
          className="!w-72 max-w-full"
        />
        <DatePicker.RangePicker
          value={range}
          onChange={(value) => {
            setRange(value)
            setPage(1)
          }}
          disabledDate={(d) => d.isAfter(dayjs(), 'day')}
          placeholder={[t('driver.from'), t('driver.to')]}
        />
        <span className="text-sm tabular-nums text-slate-600">
          {t('driver.shown', {
            shown: rows.length.toLocaleString(),
            total: orders.length.toLocaleString(),
            amount: formatSyp(deliveriesTotal(rows)),
          })}
        </span>
      </div>
      <Table
        rowKey="key"
        size="small"
        scroll={{ x: 'max-content' }}
        pagination={
          rows.length > 20
            ? { current: page, pageSize: 20, showSizeChanger: false, onChange: setPage }
            : false
        }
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
            title: t('orders.colCustomer'),
            dataIndex: 'customerName',
            render: (name, order) => <CustomerLink id={order.customerId} name={name} />,
          },
          {
            title: t('orders.colStore'),
            dataIndex: 'stores',
            render: (stores) =>
              stores.map((name) => name || t('customer.deletedExternalShop')).join('، '),
          },
          {
            title: t('driver.address'),
            dataIndex: 'address',
            render: (address) => (
              <span className="block max-w-64 truncate" dir="auto" title={address}>
                {address || t('shared.emDash')}
              </span>
            ),
          },
          {
            title: t('orders.colTotal'),
            dataIndex: 'total',
            sorter: (a, b) => a.total - b.total,
            // An outside order has no price until its purchase batch is entered.
            render: (total, order) =>
              order.isExternal && total === 0 ? (
                <span className="text-slate-400">{t('customer.unpriced')}</span>
              ) : (
                <span className="tabular-nums">{formatSyp(total)}</span>
              ),
          },
          {
            title: t('customer.orderedAt'),
            dataIndex: 'createdAt',
            sorter: (a, b) => time(a.createdAt) - time(b.createdAt),
            render: when,
          },
          {
            title: t('orders.colDeliveredAt'),
            key: 'deliveredAt',
            sorter: (a, b) =>
              deliveredAtSortValue(a.deliveredAt) - deliveredAtSortValue(b.deliveredAt) || 0,
            render: (_, order) => <DeliveryTimeCell order={order} />,
          },
        ]}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t(orders.length === 0 ? 'driver.noOrders' : 'driver.noMatch')}
            />
          ),
        }}
      />
    </Card>
  )
}

function DriverDetail({ id }) {
  const { t, i18n } = useTranslation('pages')
  const navigate = useNavigate()
  const [openOrder, setOpenOrder] = useState(/** @type {any} */ (null))
  const valid = driverPath(id) != null

  const query = useQuery({
    queryKey: queryKeys.drivers.profile(id),
    queryFn: ({ signal }) => getDriverProfile(id, { signal }),
    enabled: valid,
    // They may have delivered another since the page was last open.
    refetchOnMount: 'always',
    retry: (failures, err) => err?.status !== 404 && failures < 1,
  })
  const driver = query.data
  const BackIcon = i18n.dir() === 'rtl' ? ArrowRightOutlined : ArrowLeftOutlined

  function goBack() {
    // Opened in a tab of its own: nothing to go back to.
    if (window.history.state?.idx > 0) navigate(-1)
    else navigate('/drivers')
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
        <Alert type="warning" showIcon title={t('driver.notFound')} />
      </div>
    )
  }
  if (query.isError && !driver) {
    return (
      <div className="space-y-6">
        {header}
        <Alert
          type="error"
          showIcon
          title={t('driver.loadError')}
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
  if (!driver) {
    return (
      <div className="space-y-6">
        {header}
        <Skeleton active paragraph={{ rows: 10 }} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar size={56} icon={<CarOutlined />} className="shrink-0" />
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-slate-900">
              <bdi>{driver.name || t('driver.unnamed', { id: driver.id })}</bdi>
            </h2>
            <div className="mt-1 flex flex-wrap gap-1">
              {driver.isDeleted ? (
                <Tag color="red" className="!m-0">
                  {t('customer.deleted')}
                </Tag>
              ) : (
                <>
                  <Tag color={driver.isActive ? 'green' : undefined} className="!m-0">
                    {t(driver.isActive ? 'shared.active' : 'shared.inactive')}
                  </Tag>
                  <Tag color={driver.isAvailable ? 'cyan' : undefined} className="!m-0">
                    {t(driver.isAvailable ? 'driver.onShift' : 'driver.offShift')}
                  </Tag>
                </>
              )}
              {driver.isVerified ? (
                <Tag color="blue" className="!m-0">
                  {t('adminUsers.colVerified')}
                </Tag>
              ) : null}
            </div>
          </div>
        </div>
        {header}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label={t('driver.deliveredCount')}
          value={driver.deliveredCount.toLocaleString()}
          tone="text-green-600"
        />
        <Kpi
          label={t('driver.deliveredThisMonth')}
          value={deliveredThisMonth(driver.orders).toLocaleString()}
          tone="text-slate-900"
        />
        <Kpi
          label={t('driver.deliveredAmount')}
          value={formatSyp(driver.deliveredAmount)}
          tone="text-slate-900"
        />
        <Kpi
          label={t('driver.ratingAverage', { count: driver.ratingCount })}
          value={
            driver.ratingAverage == null ? (
              t('shared.emDash')
            ) : (
              <span dir="ltr">{driver.ratingAverage.toFixed(1)} / 5</span>
            )
          }
          tone="text-amber-500"
        />
      </div>

      <SpeedCard driver={driver} />
      <InfoCard driver={driver} />
      <DriverDocumentsCard driverId={driver.id} canUpload={!driver.isDeleted} />
      <RatingsCard ratings={driver.recentRatings} onOpen={setOpenOrder} />
      <DeliveriesCard orders={driver.orders} onOpen={setOpenOrder} />

      <OrderDetailDrawer
        open={Boolean(openOrder)}
        orderId={openOrder ? String(openOrder.id) : null}
        previewRecord={openOrder ? { orderType: openOrder.orderType } : null}
        deliveryUserId={String(driver.id)}
        driverName={driver.name || null}
        onClose={() => setOpenOrder(null)}
      />
    </div>
  )
}

export function DriverDetailPage() {
  const { id = '' } = useParams()
  // Keyed, so another driver starts with no filter and no open order.
  return <DriverDetail key={id} id={id} />
}
