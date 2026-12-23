// View: «رصيد العميل» (owner, 2026-12-15) — where the money in a customer's Taswouk wallet came
// from and how much of each source is still in it: the welcome gift, each referral reward with the
// friend's purchases that earned it, deposits and refunds — GET /api/customers/{id}/wallet.
// Reached from the customer page and from the wallet line of an order's invoice.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert, Empty, Skeleton, Table, Tag } from 'antd'
import { ArrowLeftOutlined, ArrowRightOutlined, PlusOutlined, UserOutlined } from '@ant-design/icons'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { CreditWalletModal } from '../../components/customers/CreditWalletModal.jsx'
import { CustomerLink } from '../../components/customers/CustomerLink.jsx'
import { OrderDetailDrawer } from '../../components/orders/OrderDetailDrawer.jsx'
import { queryKeys } from '../../query/queryKeys.js'
import { getCustomerWallet } from '../../services/customerService.js'
import { customerPath } from '../../utils/customerProfile.js'
import { isWalletRouteMissing, referralSummary, sourceState } from '../../utils/customerWallet.js'
import { parseInstant } from '../../utils/deliveryTime.js'
import { formatSyp } from '../../utils/externalOrder.js'
import { ORDER_STATUS_COLORS } from '../../utils/topStores.js'

const when = (value) => parseInstant(value)?.toLocaleString() ?? '—'
const day = (value) => parseInstant(value)?.toLocaleDateString() ?? '—'

const STATE_COLORS = { full: 'green', partial: 'gold', spent: undefined }
const CONDITION_COLORS = { met: 'green', met_later: 'orange', not_met: 'red', no_threshold: 'blue' }
const CONDITION_ALERTS = { met: 'success', met_later: 'warning', not_met: 'error', no_threshold: 'info' }

function Money({ value, className = '' }) {
  return (
    <span className={`tabular-nums ${className}`} dir="ltr">
      {formatSyp(value)}
    </span>
  )
}

function Kpi({ label, value, tone }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm shadow-slate-200/60">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  )
}

/** An order's number, opening it in the drawer; its status beside it. */
function OrderButton({ order, onOpen, withStatus = true }) {
  const { t } = useTranslation('pages')
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        className="cursor-pointer font-medium text-[#FF7D29] hover:underline"
        onClick={(e) => {
          e.stopPropagation()
          onOpen(order)
        }}
      >
        {t('customer.wallet.order', { number: order.number })}
      </button>
      {withStatus && order.status ? (
        <Tag color={ORDER_STATUS_COLORS[order.status]} className="!m-0">
          {t(`orders.status.${order.status}`, { defaultValue: order.status })}
        </Tag>
      ) : null}
    </span>
  )
}

function ConditionTag({ referral }) {
  const { t } = useTranslation('pages')
  return (
    <Tag color={CONDITION_COLORS[referral.condition]} className="!m-0">
      {t(`customer.wallet.referral.conditionTag.${referral.condition}`, {
        defaultValue: referral.condition,
      })}
    </Tag>
  )
}

/** What a source is: its kind, and the friend, order or deposit behind it. */
function SourceCell({ source, onOpenOrder }) {
  const { t } = useTranslation('pages')
  const { referral, order, deposit } = source
  const reached = referral?.orders.find((o) => o.reachedThreshold)
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-slate-900">
          {t(`customer.wallet.kinds.${source.kind}`, { defaultValue: source.kind })}
        </span>
        {referral ? <ConditionTag referral={referral} /> : null}
      </div>
      {referral ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
          <span>{t('customer.wallet.referral.invitee')}:</span>
          <CustomerLink id={referral.invitee.id} name={referral.invitee.name || referral.invitee.phone} />
          <span>·</span>
          <span>
            {t('customer.wallet.referral.colOwnMoney')}: <Money value={referral.spendNow} />
          </span>
          {reached ? (
            <>
              <span>·</span>
              <OrderButton order={reached} onOpen={onOpenOrder} withStatus={false} />
            </>
          ) : null}
        </div>
      ) : null}
      {order ? (
        <div className="text-xs">
          <OrderButton order={order} onOpen={onOpenOrder} />
        </div>
      ) : null}
      {deposit ? (
        <p className="text-xs text-slate-600">
          {deposit.voided ? (
            <Tag color="red" className="!me-1">
              {t('customer.wallet.depositVoided')}
            </Tag>
          ) : null}
          {t('customer.wallet.deposit', {
            amount: formatSyp(deposit.amount),
            method: deposit.methodLabel || deposit.method,
            by: deposit.recordedBy || t('shared.emDash'),
            at: when(deposit.recordedAt),
          })}
          {deposit.note ? <span className="block text-slate-500">{deposit.note}</span> : null}
        </p>
      ) : null}
      {source.description && !referral ? (
        <p className="text-xs text-slate-500">{source.description}</p>
      ) : null}
    </div>
  )
}

/** A referral reward opened: is it valid, and the friend's purchases that count towards it. */
function ReferralDetail({ referral, onOpenOrder }) {
  const { t } = useTranslation('pages')
  const facts = [
    t('customer.wallet.referral.invitedAt', { at: day(referral.invitedAt) }),
    referral.termsMinSpend != null
      ? t('customer.wallet.referral.terms', { amount: formatSyp(referral.termsMinSpend) })
      : null,
    referral.rewardRound > 0
      ? t('customer.wallet.referral.round', { count: referral.rewardRound + 1 })
      : null,
    referral.statusLabel || null,
  ].filter(Boolean)
  return (
    <div className="space-y-3 py-1">
      <Alert
        type={CONDITION_ALERTS[referral.condition] ?? 'info'}
        showIcon
        title={t(`customer.wallet.referral.condition.${referral.condition}`, {
          spend: formatSyp(referral.spendAtReward),
          now: formatSyp(referral.spendNow),
          threshold: formatSyp(referral.threshold),
          defaultValue: referral.condition,
        })}
      />
      <p className="text-xs text-slate-600">{facts.join(' · ')}</p>
      {referral.phoneFirstTime === false ? (
        <Tag color="red">{t('customer.wallet.referral.phoneNotFirst')}</Tag>
      ) : null}
      <div>
        <p className="text-sm font-medium text-slate-900">{t('customer.wallet.referral.purchases')}</p>
        <p className="mb-2 text-xs text-slate-500">{t('customer.wallet.referral.purchasesHint')}</p>
        <Table
          rowKey="key"
          size="small"
          scroll={{ x: 'max-content' }}
          pagination={false}
          dataSource={referral.orders}
          columns={[
            {
              title: t('customer.wallet.referral.colOrder'),
              key: 'order',
              render: (_, order) => (
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <OrderButton order={order} onOpen={onOpenOrder} withStatus={false} />
                  {order.reachedThreshold ? (
                    <Tag color="green" className="!m-0">
                      {t('customer.wallet.referral.reachedTag')}
                    </Tag>
                  ) : null}
                  {!order.beforeReward ? (
                    <Tag color="orange" className="!m-0">
                      {t('customer.wallet.referral.afterRewardTag')}
                    </Tag>
                  ) : null}
                </span>
              ),
            },
            { title: t('customer.wallet.referral.colDelivered'), dataIndex: 'deliveredAt', render: when },
            {
              title: t('customer.wallet.referral.colOwnMoney'),
              dataIndex: 'ownMoney',
              render: (n) => <Money value={n} />,
            },
            {
              title: t('customer.wallet.referral.colCumulative'),
              dataIndex: 'cumulative',
              render: (n) => (
                <Money
                  value={n}
                  className={referral.threshold > 0 && n >= referral.threshold ? 'font-semibold text-green-700' : ''}
                />
              ),
            },
          ]}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={t('customer.wallet.referral.noPurchases')}
              />
            ),
          }}
        />
      </div>
    </div>
  )
}

function KindsCard({ wallet }) {
  const { t } = useTranslation('pages')
  return (
    <Card title={t('customer.wallet.summaryTitle')}>
      <Table
        rowKey="kind"
        size="small"
        scroll={{ x: 'max-content' }}
        pagination={false}
        dataSource={wallet.kinds}
        columns={[
          {
            title: t('customer.wallet.colSource'),
            dataIndex: 'kind',
            render: (kind) => t(`customer.wallet.kinds.${kind}`, { defaultValue: kind }),
          },
          {
            title: t('customer.wallet.colCount'),
            dataIndex: 'count',
            align: 'center',
            render: (n) => <span className="tabular-nums">{n.toLocaleString()}</span>,
          },
          { title: t('customer.wallet.colAmount'), dataIndex: 'amount', render: (n) => <Money value={n} /> },
          {
            title: t('customer.wallet.colRemaining'),
            dataIndex: 'remaining',
            render: (n) => <Money value={n} className={n > 0 ? 'font-semibold text-slate-900' : 'text-slate-400'} />,
          },
        ]}
        summary={() =>
          wallet.kinds.length > 0 ? (
            <Table.Summary.Row>
              <Table.Summary.Cell index={0}>
                <span className="font-semibold">{t('customer.wallet.total')}</span>
              </Table.Summary.Cell>
              <Table.Summary.Cell index={1} />
              <Table.Summary.Cell index={2} />
              <Table.Summary.Cell index={3}>
                <Money value={wallet.remainingTotal} className="font-semibold text-[#FF7D29]" />
              </Table.Summary.Cell>
            </Table.Summary.Row>
          ) : null
        }
        locale={{
          emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('customer.wallet.empty')} />,
        }}
      />
    </Card>
  )
}

function SourcesCard({ wallet, onOpenOrder }) {
  const { t } = useTranslation('pages')
  return (
    <Card title={t('customer.wallet.sourcesTitle', { count: wallet.sources.length })}>
      <Table
        rowKey="key"
        size="small"
        scroll={{ x: 'max-content' }}
        pagination={wallet.sources.length > 20 ? { pageSize: 20, showSizeChanger: false } : false}
        dataSource={wallet.sources}
        expandable={{
          rowExpandable: (source) => Boolean(source.referral),
          expandedRowRender: (source) => (
            <ReferralDetail referral={source.referral} onOpenOrder={onOpenOrder} />
          ),
        }}
        columns={[
          {
            title: t('customer.wallet.colSource'),
            key: 'source',
            render: (_, source) => <SourceCell source={source} onOpenOrder={onOpenOrder} />,
          },
          { title: t('customer.wallet.colDate'), dataIndex: 'createdAt', render: when },
          { title: t('customer.wallet.colAmount'), dataIndex: 'amount', render: (n) => <Money value={n} /> },
          {
            title: t('customer.wallet.colRemaining'),
            key: 'remaining',
            render: (_, source) => {
              const state = sourceState(source)
              return (
                <div className="space-y-1">
                  <Money
                    value={source.remaining}
                    className={source.remaining > 0 ? 'font-semibold text-slate-900' : 'text-slate-400'}
                  />
                  <div className="flex flex-wrap gap-1">
                    <Tag color={STATE_COLORS[state]} className="!m-0">
                      {t(`customer.wallet.state.${state}`)}
                    </Tag>
                    {source.revoked > 0 ? (
                      <Tag color="red" className="!m-0">
                        {t('customer.wallet.revoked', { amount: formatSyp(source.revoked) })}
                      </Tag>
                    ) : null}
                  </div>
                </div>
              )
            },
          },
        ]}
        locale={{
          emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('customer.wallet.empty')} />,
        }}
      />
    </Card>
  )
}

function EntriesCard({ wallet, onOpenOrder }) {
  const { t } = useTranslation('pages')
  return (
    <Card title={t('customer.wallet.entriesTitle', { count: wallet.entries.length })}>
      <Table
        rowKey="id"
        size="small"
        scroll={{ x: 'max-content' }}
        pagination={wallet.entries.length > 20 ? { pageSize: 20, showSizeChanger: false } : false}
        dataSource={wallet.entries}
        columns={[
          { title: t('customer.wallet.colDate'), dataIndex: 'createdAt', render: when },
          {
            title: t('customer.wallet.colKind'),
            dataIndex: 'kind',
            render: (kind) => t(`customer.wallet.kinds.${kind}`, { defaultValue: kind }),
          },
          {
            title: t('customer.wallet.colDescription'),
            key: 'description',
            render: (_, entry) => (
              <div className="space-y-1">
                {entry.description ? <p className="text-sm">{entry.description}</p> : null}
                {entry.order ? (
                  <div className="text-xs">
                    <OrderButton order={entry.order} onOpen={onOpenOrder} />
                  </div>
                ) : null}
                {entry.gap !== 0 ? (
                  <Tag color="red" className="!m-0">
                    {t('customer.wallet.gap', { amount: formatSyp(entry.gap) })}
                  </Tag>
                ) : null}
              </div>
            ),
          },
          {
            title: t('customer.wallet.colAmount'),
            dataIndex: 'amount',
            render: (n) => (
              <span className={`font-medium tabular-nums ${n < 0 ? 'text-red-700' : 'text-green-700'}`} dir="ltr">
                {n > 0 ? '+' : ''}
                {formatSyp(n)}
              </span>
            ),
          },
          {
            title: t('customer.wallet.colBalanceAfter'),
            dataIndex: 'balanceAfter',
            render: (n) => <Money value={n} />,
          },
        ]}
        locale={{
          emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('customer.wallet.empty')} />,
        }}
      />
    </Card>
  )
}

function CustomerWallet({ id }) {
  const { t, i18n } = useTranslation('pages')
  const navigate = useNavigate()
  const [openOrder, setOpenOrder] = useState(/** @type {any} */ (null))
  const [creditOpen, setCreditOpen] = useState(false)
  const valid = customerPath(id) != null

  const query = useQuery({
    queryKey: queryKeys.orders.customerWallet(id),
    queryFn: ({ signal }) => getCustomerWallet(id, { signal }),
    enabled: valid,
    // Reached from an order someone may have just cancelled.
    refetchOnMount: 'always',
    retry: (failures, err) => err?.status !== 404 && failures < 1,
  })
  const wallet = query.data
  const routeMissing = query.isError && isWalletRouteMissing(query.error)
  const BackIcon = i18n.dir() === 'rtl' ? ArrowRightOutlined : ArrowLeftOutlined

  function goBack() {
    // Opened in a tab of its own: back to the customer.
    if (window.history.state?.idx > 0) navigate(-1)
    else navigate(customerPath(id) ?? '/users/customers')
  }

  const header = (
    <Button type="button" variant="secondary" onClick={goBack}>
      <BackIcon className="me-2" />
      {t('shared.back')}
    </Button>
  )

  if (routeMissing) {
    return (
      <div className="space-y-6">
        {header}
        <Alert type="info" showIcon title={t('customer.wallet.backendMissing')} />
      </div>
    )
  }
  if (!valid || (query.isError && query.error?.status === 404)) {
    return (
      <div className="space-y-6">
        {header}
        <Alert type="warning" showIcon title={t('customer.notFound')} />
      </div>
    )
  }
  if (query.isError && !wallet) {
    return (
      <div className="space-y-6">
        {header}
        <Alert
          type="error"
          showIcon
          title={t('customer.wallet.loadError')}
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
  if (!wallet) {
    return (
      <div className="space-y-6">
        {header}
        <Skeleton active paragraph={{ rows: 10 }} />
      </div>
    )
  }

  const name = wallet.customer.name || t('customer.unnamed', { id: wallet.customer.id ?? id })
  const referrals = referralSummary(wallet.sources)
  const openOrderFor = (order) => setOpenOrder(order)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-slate-900">
            {t('customer.wallet.title')}: <bdi>{name}</bdi>
          </h2>
          <Link
            to={customerPath(id) ?? '/users/customers'}
            className="mt-1 inline-flex items-center gap-1 text-sm text-[#FF7D29] hover:underline"
          >
            <UserOutlined />
            {t('customer.wallet.backToCustomer')}
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* The server refuses a deleted account. */}
          {wallet.customer.isDeleted ? null : (
            <Button type="button" onClick={() => setCreditOpen(true)}>
              <PlusOutlined className="me-2" />
              {t('customer.wallet.credit.button')}
            </Button>
          )}
          {header}
        </div>
      </div>

      <p className="text-sm text-slate-600">{t('customer.wallet.intro')}</p>

      {wallet.unexplained !== 0 ? (
        <Alert
          type="error"
          showIcon
          title={t('customer.wallet.unexplainedTitle', { amount: formatSyp(wallet.unexplained) })}
          description={t('customer.wallet.unexplainedBody')}
        />
      ) : null}
      {referrals.unmetCount > 0 ? (
        <Alert
          type="warning"
          showIcon
          title={t('customer.wallet.unmetTitle', {
            count: referrals.unmetCount,
            threshold: formatSyp(wallet.referralMinSpend),
          })}
          description={t('customer.wallet.unmetBody', {
            amount: formatSyp(referrals.unmetAmount),
            remaining: formatSyp(referrals.unmetRemaining),
          })}
          action={
            <Link to="/referrals" className="text-sm text-[#FF7D29] hover:underline">
              {t('customer.wallet.openReferrals')}
            </Link>
          }
        />
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={t('customer.wallet.balance')} value={formatSyp(wallet.balance)} tone="text-[#FF7D29]" />
        <Kpi label={t('customer.wallet.credited')} value={formatSyp(wallet.credited)} tone="text-green-600" />
        <Kpi label={t('customer.wallet.spent')} value={formatSyp(wallet.spent)} tone="text-red-600" />
        <Kpi
          label={t('customer.wallet.referralsKpi', { n: referrals.count })}
          value={formatSyp(referrals.amount)}
          tone="text-slate-900"
        />
      </div>

      <KindsCard wallet={wallet} />
      <SourcesCard wallet={wallet} onOpenOrder={openOrderFor} />
      <EntriesCard wallet={wallet} onOpenOrder={openOrderFor} />

      <OrderDetailDrawer
        open={Boolean(openOrder)}
        orderId={openOrder ? String(openOrder.id) : null}
        previewRecord={openOrder ? { orderType: openOrder.orderType } : null}
        onClose={() => setOpenOrder(null)}
      />
      <CreditWalletModal
        open={creditOpen}
        customerId={id}
        name={name}
        balance={wallet.balance}
        onClose={() => setCreditOpen(false)}
      />
    </div>
  )
}

export function CustomerWalletPage() {
  const { id = '' } = useParams()
  // Keyed, so another customer starts with no open order.
  return <CustomerWallet key={id} id={id} />
}
