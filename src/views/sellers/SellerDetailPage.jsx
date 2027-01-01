// View: one merchant (owner, 2027-01-01) — their details, and the orders, products and sales of their
// stores — GET /api/accounts/admin/users/seller/{id}/profile.
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert, Avatar, Descriptions, Empty, Skeleton, Table, Tag } from 'antd'
import { ArrowLeftOutlined, ArrowRightOutlined, ShopOutlined } from '@ant-design/icons'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { storeProductPaths } from '../../constants/services.js'
import { queryKeys } from '../../query/queryKeys.js'
import { getSellerProfile } from '../../services/adminService.js'
import { parseInstant } from '../../utils/deliveryTime.js'
import { formatSyp } from '../../utils/externalOrder.js'
import { sellerPath } from '../../utils/sellerProfile.js'
import { storeOrdersLogPath } from '../../utils/storeOrders.js'

const LINK = 'font-medium text-[#FF7D29] hover:underline'
const when = (value) => parseInstant(value)?.toLocaleString() ?? '—'
const time = (value) => parseInstant(value)?.getTime() ?? 0
const number = (value) => <span className="tabular-nums">{value.toLocaleString()}</span>

function Kpi({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm shadow-slate-200/60">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </div>
  )
}

function InfoCard({ seller }) {
  const { t } = useTranslation('pages')
  const text = (value) => (value ? <bdi>{value}</bdi> : null)
  const rows = [
    ['id', `#${seller.id}`],
    ['firstName', text(seller.firstName)],
    ['lastName', text(seller.lastName)],
    [
      'phone',
      seller.phone ? (
        <a href={`tel:${seller.phone}`} dir="ltr">
          {seller.phone}
        </a>
      ) : null,
    ],
    [
      'email',
      seller.email ? (
        <a href={`mailto:${seller.email}`} dir="ltr">
          {seller.email}
        </a>
      ) : null,
    ],
    ['governorate', text(seller.governorate)],
    ['residence', text(seller.residence)],
    ['joinedAt', parseInstant(seller.joinedAt)?.toLocaleDateString()],
  ]
  return (
    <Card
      title={t('seller.info')}
      actions={
        seller.isDeleted ? null : (
          <Button as={Link} variant="secondary" to={`/sellers/${seller.id}/edit`}>
            {t('seller.edit')}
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
          label: t(`seller.${key}`),
          children: value || t('shared.emDash'),
        }))}
      />
    </Card>
  )
}

function StoresCard({ stores }) {
  const { t } = useTranslation('pages')
  return (
    <Card title={t('seller.stores', { count: stores.length })}>
      <Table
        rowKey="key"
        size="small"
        scroll={{ x: 'max-content' }}
        pagination={false}
        dataSource={stores}
        columns={[
          {
            title: t('seller.store'),
            dataIndex: 'name',
            render: (name, store) => (
              <span className="inline-flex items-center gap-2">
                <bdi className="font-medium text-slate-900">{name || `#${store.id}`}</bdi>
                {store.isActive ? null : <Tag className="!m-0">{t('shared.inactive')}</Tag>}
              </span>
            ),
          },
          {
            title: t('seller.ordersCount'),
            dataIndex: 'ordersCount',
            sorter: (a, b) => a.ordersCount - b.ordersCount,
            // An old mall never joined to a store has no list of its own.
            render: (value, store) =>
              store.kind === 'store' ? (
                <Link to={storeOrdersLogPath(store.id)} className={LINK}>
                  {number(value)}
                </Link>
              ) : (
                number(value)
              ),
          },
          { title: t('seller.delivered'), dataIndex: 'deliveredCount', render: number },
          { title: t('seller.open'), dataIndex: 'openCount', render: number },
          { title: t('seller.cancelled'), dataIndex: 'cancelledCount', render: number },
          {
            title: t('seller.productsCount'),
            dataIndex: 'productsCount',
            sorter: (a, b) => a.productsCount - b.productsCount,
            render: (value, store) =>
              store.kind === 'store' ? (
                <Link to={storeProductPaths({ storeType: store.storeType, storeId: store.id }).list} className={LINK}>
                  {number(value)}
                </Link>
              ) : (
                t('shared.emDash')
              ),
          },
          {
            title: t('seller.salesAmount'),
            dataIndex: 'salesAmount',
            sorter: (a, b) => a.salesAmount - b.salesAmount,
            render: (value) => <span className="tabular-nums">{formatSyp(value)}</span>,
          },
          {
            title: t('seller.lastOrder'),
            dataIndex: 'lastOrderAt',
            sorter: (a, b) => time(a.lastOrderAt) - time(b.lastOrderAt),
            render: when,
          },
        ]}
        locale={{
          emptyText: (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('seller.noStores')} />
          ),
        }}
      />
    </Card>
  )
}

export function SellerDetailPage() {
  const { t, i18n } = useTranslation('pages')
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const valid = sellerPath(id) != null
  const query = useQuery({
    queryKey: queryKeys.sellers.profile(id),
    queryFn: ({ signal }) => getSellerProfile(id, { signal }),
    enabled: valid,
    // Orders keep coming while the page is closed.
    refetchOnMount: 'always',
    retry: (failures, err) => err?.status !== 404 && failures < 1,
  })
  const seller = query.data
  const BackIcon = i18n.dir() === 'rtl' ? ArrowRightOutlined : ArrowLeftOutlined

  function goBack() {
    // Opened in a tab of its own: nothing to go back to.
    if (window.history.state?.idx > 0) navigate(-1)
    else navigate('/sellers')
  }

  const header = (
    <Button type="button" variant="secondary" onClick={goBack}>
      <BackIcon className="me-2" />
      {t('shared.back')}
    </Button>
  )

  if (!seller) {
    let body = <Skeleton active paragraph={{ rows: 10 }} />
    if (!valid || query.error?.status === 404) {
      body = <Alert type="warning" showIcon title={t('seller.notFound')} />
    } else if (query.isError) {
      body = (
        <Alert
          type="error"
          showIcon
          title={t('seller.loadError')}
          description={query.error?.message}
          action={
            <Button type="button" variant="ghost" onClick={() => query.refetch()}>
              {t('shared.retry')}
            </Button>
          }
        />
      )
    }
    return (
      <div className="space-y-6">
        {header}
        {body}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar size={56} icon={<ShopOutlined />} className="shrink-0" />
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-slate-900">
              <bdi>{seller.name || t('seller.unnamed', { id: seller.id })}</bdi>
            </h2>
            <div className="mt-1 flex flex-wrap gap-1">
              {seller.isDeleted ? (
                <Tag color="red" className="!m-0">
                  {t('customer.deleted')}
                </Tag>
              ) : (
                <Tag color={seller.isActive ? 'green' : undefined} className="!m-0">
                  {t(seller.isActive ? 'shared.active' : 'shared.inactive')}
                </Tag>
              )}
              {seller.isVerified ? (
                <Tag color="blue" className="!m-0">
                  {t('adminUsers.colVerified')}
                </Tag>
              ) : null}
            </div>
          </div>
        </div>
        {header}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi
          label={t('seller.ordersCount')}
          value={seller.ordersCount.toLocaleString()}
          hint={t('seller.ordersHint', {
            delivered: seller.deliveredCount.toLocaleString(),
            open: seller.openCount.toLocaleString(),
            cancelled: seller.cancelledCount.toLocaleString(),
          })}
        />
        <Kpi
          label={t('seller.productsCount')}
          value={seller.productsCount.toLocaleString()}
          hint={t('seller.productsHint', { active: seller.activeProductsCount.toLocaleString() })}
        />
        <Kpi
          label={t('seller.salesAmount')}
          value={formatSyp(seller.salesAmount)}
          hint={t('seller.salesHint')}
        />
      </div>

      <InfoCard seller={seller} />
      <StoresCard stores={seller.stores} />
    </div>
  )
}
