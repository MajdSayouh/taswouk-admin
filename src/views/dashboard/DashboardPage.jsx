// View layer: dashboard home — «شو لازم أعمل هلق؟» (owner, 2026-12-14). Top to bottom: what is
// waiting («بحاجة لانتباهك»), shortcuts, the key numbers, the latest orders and the most ordered
// products, then the analytics (charts, products by section, top stores) in a fold that is open on
// wide screens and closed on phones. Every number comes from data already loaded.
import { lazy, Suspense, useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Alert, Collapse, Skeleton } from 'antd'
import { useDashboardViewModel } from '../../viewmodels/useDashboardViewModel'
import { useModerationPendingQuery } from '../../viewmodels/useProductModerationViewModel.js'
import { usePendingExternalInvoices } from '../../viewmodels/useExternalInvoicesViewModel.js'
import { useOrderDriverAssignments } from '../../hooks/useOrderDriverAssignments.js'
import { Card } from '../../components/ui/Card'
import { PageLoader } from '../../components/ui/PageLoader.jsx'
import { TopStoresCard } from '../../components/dashboard/TopStoresCard.jsx'
import { ProductsBySectionCard } from '../../components/dashboard/ProductsBySectionCard.jsx'
import { AttentionCards } from '../../components/dashboard/AttentionCards.jsx'
import { QuickActions } from '../../components/dashboard/QuickActions.jsx'
import { CustomerLink } from '../../components/customers/CustomerLink.jsx'
import { OrderDetailDrawer } from '../../components/orders/OrderDetailDrawer.jsx'
import { getFulfillmentProgressPercent } from '../../utils/orderFulfillment.js'
import { orderListAmounts } from '../../utils/orderListAmounts.js'
import { ordersAwaitingDriver } from '../orders/ordersListQuery.js'
import { effectiveDriverId } from '../orders/driverOptions.js'
import { attentionCards, mostOrderedProducts, quickActions, sellerItemFilter } from './dashboardHome.js'

const DashboardCharts = lazy(() =>
  import('../../components/dashboard/DashboardCharts.jsx').then((m) => ({
    default: m.DashboardCharts,
  })),
)

/** Analytics start open from lg (992px, Ant Design's breakpoint) and folded on phones. */
const ANALYTICS_OPEN_QUERY = '(min-width: 992px)'

function formatAmount(amount) {
  const n = Number(amount) || 0
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function KpiValue({ loading, children }) {
  if (loading) {
    return <Skeleton.Input active size="small" className="!h-9 !w-32 !min-w-0 mt-1" />
  }
  return children
}

const kpiCardClass = 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm'
const kpiTitleClass = 'text-sm font-medium text-slate-600'
// Amounts stay on one line: smaller in the four-column row (xl), large elsewhere.
const kpiMoneyClass = 'mt-1 whitespace-nowrap text-2xl sm:text-3xl xl:text-2xl 2xl:text-3xl font-semibold tabular-nums'

export function DashboardPage() {
  const { t } = useTranslation('pages')
  const {
    stats,
    recentOrders,
    orderRows,
    productRows,
    lineStats,
    chartByStatus,
    pipelineMix,
    pieByStatus,
    dailyTrend,
    outcomeRevenue,
    usersByRole,
    totalUserAccounts,
    productsBySection,
    productsBySectionLoading,
    isAdmin,
    ordersLoading,
    productsLoading,
    chartsReady,
    productsError,
    ordersError,
    usersError,
    refetch,
  } = useDashboardViewModel()

  // Same queries as the sidebar badges of «مراجعة المنتجات» and «أسعار الطلبات العالمية».
  const moderationQuery = useModerationPendingQuery({ enabled: isAdmin })
  const externalInvoicesQuery = usePendingExternalInvoices({ enabled: isAdmin })
  const { getDriverId } = useOrderDriverAssignments()
  const driverIdOf = useCallback(
    (order) => effectiveDriverId(order, { isAdmin, localDriverId: getDriverId }),
    [getDriverId, isAdmin],
  )

  // New orders and «بانتظار سائق» are counted on the orders list itself, so each card's number is
  // exactly what its link opens there.
  const cards = attentionCards({
    isAdmin,
    counts: {
      pendingOrders: stats.pendingOrders,
      awaitingDriver: isAdmin ? ordersAwaitingDriver(orderRows, driverIdOf).length : 0,
      moderation: moderationQuery.data?.pending_count,
      externalInvoices: externalInvoicesQuery.data?.count,
    },
    loading: {
      pendingOrders: ordersLoading,
      awaitingDriver: ordersLoading,
      moderation: moderationQuery.isLoading,
      externalInvoices: externalInvoicesQuery.isLoading,
    },
  })

  // «الأكثر طلباً»: a seller only sees their own products (their product list tells which).
  const mostOrdered = useMemo(
    () => mostOrderedProducts(lineStats, { keep: isAdmin ? undefined : sellerItemFilter(productRows) }),
    [lineStats, productRows, isAdmin],
  )
  const mostOrderedLoading = ordersLoading || (!isAdmin && productsLoading)

  const [analyticsOpen, setAnalyticsOpen] = useState(
    () => globalThis.matchMedia?.(ANALYTICS_OPEN_QUERY).matches ?? true,
  )
  const [detailOrder, setDetailOrder] = useState(/** @type {Record<string, any> | null} */ (null))

  const formatMoney = (n) => t('dashboard.currency', { amount: formatAmount(n) })

  const chartCaptions = useMemo(
    () => ({
      sectionOrdersLabel: t('dashboard.sectionOrders'),
      sectionUsersLabel: t('dashboard.sectionUsers'),
      chartByStatus: t('dashboard.chartByStatus'),
      chartRevenueSplit: t('dashboard.chartRevenueSplit'),
      chartOrdersPie: t('dashboard.chartOrdersPie'),
      chartDailyVolume: t('dashboard.chartDailyVolume'),
      chartDailyRevenue: t('dashboard.chartDailyRevenue'),
      chartOutcomeSplit: t('dashboard.chartOutcomeSplit'),
      chartUsersByRole: t('dashboard.chartUsersByRole'),
      kpiTotalUsers: t('dashboard.kpiTotalUsers'),
    }),
    [t],
  )

  return (
    <div className="flex flex-col gap-8">
      {(productsError || ordersError || usersError) && (
        <div className="space-y-2">
          {productsError ? (
            <Alert
              type="error"
              title={t('dashboard.products')}
              description={productsError}
              showIcon
              action={
                <button
                  type="button"
                  className="text-sm text-[#FF7D29] font-medium"
                  onClick={() => refetch()}
                >
                  {t('shared.retry')}
                </button>
              }
            />
          ) : null}
          {ordersError ? (
            <Alert
              type="warning"
              title={t('dashboard.orders')}
              description={ordersError}
              showIcon
            />
          ) : null}
          {usersError ? (
            <Alert
              type="warning"
              title={t('dashboard.users')}
              description={usersError}
              showIcon
            />
          ) : null}
        </div>
      )}

      <AttentionCards cards={cards} />

      <QuickActions actions={quickActions(isAdmin)} />

      <section aria-labelledby="dashboard-kpi-title">
        <h2 id="dashboard-kpi-title" className="mb-3 text-sm font-semibold text-slate-800">
          {t('dashboard.keyNumbers')}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className={kpiCardClass}>
            <p className={kpiTitleClass}>{t('dashboard.deliveredRevenue')}</p>
            <KpiValue loading={ordersLoading}>
              <p className={`${kpiMoneyClass} text-[#FF7D29]`}>
                {formatMoney(stats.deliveredRevenue)}
              </p>
            </KpiValue>
            <p className="mt-1 text-xs text-slate-500">{t('dashboard.deliveredRevenueSub')}</p>
            <p className="mt-2 text-xs text-slate-600">
              <span className="text-slate-400">{t('dashboard.todayDelivered')}: </span>
              {ordersLoading ? '…' : formatMoney(stats.todayDeliveredTotal)}
            </p>
          </div>

          <div className={kpiCardClass}>
            <p className={kpiTitleClass}>{t('dashboard.pipelineValue')}</p>
            <KpiValue loading={ordersLoading}>
              <p className={`${kpiMoneyClass} text-slate-900`}>
                {formatMoney(stats.pipelineValue)}
              </p>
            </KpiValue>
            <p className="mt-1 text-xs text-slate-500">{t('dashboard.pipelineSub')}</p>
          </div>

          <div className={kpiCardClass}>
            <p className={kpiTitleClass}>{t('dashboard.ordersCard')}</p>
            <KpiValue loading={ordersLoading}>
              <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">
                {stats.totalOrders.toLocaleString()}
              </p>
            </KpiValue>
            <p className="mt-1 text-xs text-amber-700">
              {ordersLoading
                ? '…'
                : t('dashboard.pendingFulfillment', { count: stats.pendingOrders })}
            </p>
          </div>

          <div className={kpiCardClass}>
            <p className={kpiTitleClass}>{t('dashboard.activeProducts')}</p>
            <KpiValue loading={productsLoading}>
              <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">
                {stats.activeProducts.toLocaleString()}
              </p>
            </KpiValue>
            <p className="mt-1 text-xs text-slate-500">{t('dashboard.activeProductsSub')}</p>
            <p className="mt-2 text-xs text-slate-600">
              <span className="text-slate-400">{t('dashboard.uniqueBuyers')}: </span>
              {ordersLoading ? '…' : stats.uniqueBuyers.toLocaleString()}
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="dashboard-activity-title">
        <h2 id="dashboard-activity-title" className="mb-3 text-sm font-semibold text-slate-800">
          {t('dashboard.sectionActivity')}
        </h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card
            title={t('dashboard.recentOrders')}
            actions={
              <Link to="/orders" className="text-xs font-medium text-[#FF7D29] hover:underline">
                {t('dashboard.allOrders')}
              </Link>
            }
          >
            <div className="space-y-1 text-sm">
              {ordersLoading ? (
                <Skeleton active paragraph={{ rows: 4 }} />
              ) : recentOrders.length === 0 && !ordersError ? (
                <p className="text-slate-500">{t('dashboard.noOrdersYet')}</p>
              ) : null}
              {!ordersLoading
                ? recentOrders.map((order) => {
                    const pct = getFulfillmentProgressPercent(order.status)
                    const { value, cash } = orderListAmounts(order)
                    return (
                      <div
                        key={order.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setDetailOrder(order)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setDetailOrder(order)
                          }
                        }}
                        aria-label={t('dashboard.openOrder', { order: order.number })}
                        className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border-b border-slate-100 px-2 py-2.5 outline-none transition-colors last:border-0 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-[#FF7D29]/35"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 truncate">{order.number}</p>
                          {/* The name links to the customer; that click should not also open the order. */}
                          <p className="text-xs text-slate-500 truncate" onClick={(e) => e.stopPropagation()}>
                            <CustomerLink id={order.customerId} name={order.customerName} />
                          </p>
                        </div>
                        <div className="text-end shrink-0">
                          <p className="text-sm font-semibold tabular-nums text-slate-900">
                            {formatMoney(value)}
                          </p>
                          {isAdmin && cash != null ? (
                            <p className="text-xs tabular-nums text-slate-500">
                              {t('orders.cashPart')} {formatMoney(cash)}
                            </p>
                          ) : null}
                          <div className="mt-1 flex items-center gap-2 justify-end">
                            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-[#FF7D29]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-[10px] text-slate-500 tabular-nums w-8">{pct}%</span>
                          </div>
                        </div>
                      </div>
                    )
                  })
                : null}
            </div>
          </Card>

          <Card title={t('dashboard.mostOrdered.title')}>
            <p className="mb-3 text-xs text-slate-500">
              {isAdmin ? t('dashboard.mostOrdered.basisAdmin') : t('dashboard.mostOrdered.basisSeller')}
            </p>
            <div className="space-y-1 text-sm">
              {mostOrderedLoading ? (
                <Skeleton active paragraph={{ rows: 4 }} />
              ) : mostOrdered.length === 0 ? (
                <p className="text-slate-500">{t('dashboard.mostOrdered.empty')}</p>
              ) : (
                mostOrdered.map((product) => {
                  const body = (
                    <>
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-md border border-slate-200 object-cover"
                        />
                      ) : (
                        <span className="h-9 w-9 shrink-0 rounded-md bg-slate-100" aria-hidden />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-slate-900 truncate">{product.name}</span>
                        {isAdmin && product.storeName ? (
                          <span className="block text-xs text-slate-500 truncate">{product.storeName}</span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-end">
                        <span className="block text-sm font-semibold tabular-nums text-slate-900">
                          {t('dashboard.mostOrdered.quantity', { count: product.quantity })}
                        </span>
                        <span className="block text-xs text-slate-500">
                          {t('dashboard.mostOrdered.inOrders', { count: product.orders })}
                        </span>
                      </span>
                    </>
                  )
                  const rowClass =
                    'flex items-center gap-3 rounded-lg border-b border-slate-100 px-2 py-2.5 last:border-0'
                  return product.productId ? (
                    <Link
                      key={product.key}
                      to={`/products/${product.productId}`}
                      className={`${rowClass} transition-colors hover:bg-slate-50`}
                    >
                      {body}
                    </Link>
                  ) : (
                    <div key={product.key} className={rowClass}>
                      {body}
                    </div>
                  )
                })
              )}
            </div>
          </Card>
        </div>
      </section>

      <Collapse
        ghost
        activeKey={analyticsOpen ? ['analytics'] : []}
        onChange={(keys) => setAnalyticsOpen((Array.isArray(keys) ? keys : [keys]).includes('analytics'))}
        className="dashboard-analytics !-mx-4"
        items={[
          {
            key: 'analytics',
            label: <span className="text-sm font-semibold text-slate-800">{t('dashboard.analytics')}</span>,
            // Rendered on first open only: phones start folded and do not load the charts.
            children: (
              <div className="flex flex-col gap-6">
                <Card>
                  {chartsReady ? (
                    <Suspense fallback={<PageLoader />}>
                      <DashboardCharts
                        chartByStatus={chartByStatus}
                        pipelineMix={pipelineMix}
                        pieByStatus={pieByStatus}
                        dailyTrend={dailyTrend}
                        outcomeRevenue={outcomeRevenue}
                        usersByRole={isAdmin ? usersByRole : undefined}
                        totalUserAccounts={isAdmin ? totalUserAccounts : undefined}
                        nameForUserRole={
                          isAdmin
                            ? (key) => {
                                const K = String(key).toUpperCase()
                                if (['ADMIN', 'SELLER', 'CUSTOMER', 'DELIVERY', 'MOLL', 'UNKNOWN'].includes(K)) {
                                  return t(`adminUsers.role.${K}`)
                                }
                                return K
                              }
                            : undefined
                        }
                        nameForStatus={(key) => t(`orders.status.${key}`)}
                        nameForMix={(key) =>
                          key === 'delivered' ? t('dashboard.legendDelivered') : t('dashboard.legendPipeline')
                        }
                        nameForOutcome={(key) =>
                          key === 'delivered'
                            ? t('dashboard.legendDelivered')
                            : key === 'pipeline'
                              ? t('dashboard.legendPipeline')
                              : t('dashboard.legendCancelled')
                        }
                        nameOther={t('dashboard.legendOther')}
                        formatCurrency={formatMoney}
                        captions={chartCaptions}
                      />
                    </Suspense>
                  ) : (
                    <PageLoader />
                  )}
                </Card>

                {isAdmin ? (
                  <ProductsBySectionCard
                    total={productsError ? null : stats.activeProducts}
                    totalLoading={productsLoading}
                    bySection={productsBySection}
                    sectionsLoading={productsBySectionLoading}
                  />
                ) : null}

                {isAdmin ? <TopStoresCard formatMoney={formatMoney} /> : null}
              </div>
            ),
          },
        ]}
      />

      <OrderDetailDrawer
        open={Boolean(detailOrder)}
        orderId={detailOrder ? String(detailOrder.id) : null}
        previewRecord={detailOrder}
        deliveryUserId={detailOrder ? driverIdOf(detailOrder) : null}
        driverName={detailOrder?.deliveryUserName ?? null}
        onClose={() => setDetailOrder(null)}
      />
    </div>
  )
}
