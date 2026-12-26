// View: orders — status tabs (and the external orders by stage), one search box, «فلاتر متقدمة», and per row the next step as one
// button (the rest in «⋯»). Filters live in the link (?status=pending&q=…&page=2). Clicking a row
// opens the order in a side drawer; expanding it shows the fulfillment stepper.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next'
import { useOrdersViewModel } from '../../viewmodels/useOrdersViewModel'
import { useQuery } from '@tanstack/react-query'
import {
  assignDeliveryOrderForType,
  getOpenDeliveryOffers,
  getOrderById,
  sendOrderToAllDrivers,
  updateOrderStatusForRecord,
} from '../../services/orderService.js'
import { queryClient } from '../../query/queryClient.js'
import { queryKeys } from '../../query/queryKeys.js'
import { OrderFulfillmentStepper } from '../../components/orders/OrderFulfillmentStepper.jsx'
import { OrderAmountCell } from '../../components/orders/OrderAmountCell.jsx'
import { OrderDetailDrawer } from '../../components/orders/OrderDetailDrawer.jsx'
import { CancelReasonModal } from '../../components/orders/CancelReasonModal.jsx'
import { ExternalOrderTag } from '../../components/orders/ExternalOrderTag.jsx'
import { ExternalOrderProductCell } from '../../components/orders/ExternalOrderProductCell.jsx'
import { CustomerLink } from '../../components/customers/CustomerLink.jsx'
import { CancellationReasonText } from '../../components/orders/CancellationReasonText.jsx'
import { DeliveryTimeCell } from '../../components/orders/DeliveryTimeCell.jsx'
import { ScheduledForTag } from '../../components/orders/ScheduledForTag.jsx'
import { deliveredAtSortValue } from '../../utils/deliveryTime.js'
import { useOrderDriverAssignments } from '../../hooks/useOrderDriverAssignments.js'
import { useDriversViewModel } from '../../viewmodels/useDriversViewModel.js'
import { useAuthStore, isAdminRole } from '../../store/authStore.js'
import { Card } from '../../components/ui/Card'
import { Table, Tag, Button, Alert, Spin, Select, Tabs, Input, message, Tooltip, Pagination, Empty } from 'antd'
import {
  EXTERNAL_STAGES,
  canAdminCancelOrder,
  orderStage,
  stageLabelKey,
} from '../../utils/orderFulfillment.js'
import { buildDashboardPagination, DASHBOARD_TABLE_PROPS } from '../../components/tables/tableDefaults.js'
import {
  ORDER_STATUSES,
  ORDER_TABS,
  buildOrdersListParams,
  clampPage,
  countAdvancedFilters,
  countExternalByStage,
  countOrdersByTab,
  filterOrders,
  newOrderIds,
  ordersInTab,
  parseOrdersListParams,
  presentOrderStatuses,
  readOrdersPageSize,
  writeOrdersPageSize,
} from './ordersListQuery.js'
import { ASSIGN_DRIVER_STATUSES, isRealOrder } from './orderNextAction.js'
import {
  buildDriverSelectOptions,
  driverOptionsFor,
  driverPickerAfter,
  driverPickerKey,
  openOffersByOrder,
  pickableDrivers,
  SEND_TO_ALL,
  resolveAssignedDriver,
  sellerDriverText,
  effectiveDriverId as driverIdOfOrder,
} from './driverOptions.js'
import { OrderActionCell } from './OrderActionCell.jsx'
import { OrdersAdvancedFilters } from './OrdersAdvancedFilters.jsx'

/** Show driver name (read-only) instead of assign UI once pipeline passes preparation / delivery. */
const DRIVER_ASSIGNED_READONLY_STATUSES = new Set(['preparing', 'out_for_delivery', 'delivered'])

/** How long a row that just arrived stays highlighted (matches the CSS animation). */
const FRESH_ROW_MS = 6000

/** Demo drivers (src/mock) fill an empty driver list in local development only. */
const ALLOW_MOCK_DRIVERS = Boolean(import.meta.env.DEV)

const STATUS_TAG_COLORS = {
  pending: 'gold',
  confirmed: 'blue',
  preparing: 'geekblue',
  out_for_delivery: 'cyan',
  shipped: 'purple',
  delivered: 'green',
  cancelled: 'red',
}

function orderTypeLabel(record, t) {
  const type = String(record?.orderType ?? '').toLowerCase()
  if (type === 'mall') return t('orders.orderTypes.mall')
  if (record?.isExternal || type === 'external') return t('orders.orderTypes.external')
  if (type === 'store') return t('orders.orderTypes.store')
  return type ? type.replace(/_/g, ' ') : t('shared.emDash')
}

/** «وقت التسليم» under the status tag, when there is something to say. */
function showsDeliveryTime(record) {
  const status = String(record?.status ?? '').toLowerCase()
  const parts = Array.isArray(record?.parts) ? record.parts : []
  return Boolean(record?.deliveredAt) || status === 'out_for_delivery' || (status !== 'cancelled' && parts.length > 1)
}

export function OrdersListPage() {
  const { t } = useTranslation('pages')
  const user = useAuthStore((s) => s.user)
  const isAdmin = Boolean(user && isAdminRole(user.role))
  const { orders, loading, error, fetchOrders } = useOrdersViewModel()
  const { assignments, assign, getDriverId } = useOrderDriverAssignments()
  const { drivers: apiDrivers, loading: driversLoading } = useDriversViewModel({
    fetchOnMount: isAdmin,
  })
  // What is on offer to the drivers now: a driver may take it at any moment, so it is read again often.
  const openOffersQuery = useQuery({
    queryKey: queryKeys.orders.openOffers(),
    queryFn: getOpenDeliveryOffers,
    enabled: isAdmin,
    refetchInterval: isAdmin ? 15_000 : false,
  })
  const offerByOrder = useMemo(() => openOffersByOrder(openOffersQuery.data), [openOffersQuery.data])

  // ── Filters, in the link ────────────────────────────────────────────────────────────────────
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = useMemo(() => parseOrdersListParams(searchParams), [searchParams])
  /** Typing replaces the history entry; a tab or page change adds one, so Back returns to it. */
  const updateFilters = useCallback(
    (patch, { push = false } = {}) => {
      setSearchParams(
        (prev) => {
          const next = { ...parseOrdersListParams(prev), ...patch }
          if (!('page' in patch)) next.page = 1
          return buildOrdersListParams(next)
        },
        { replace: !push },
      )
    },
    [setSearchParams],
  )
  const [pageSize, setPageSize] = useState(() => readOrdersPageSize())

  /** The driver on an order (shared with the dashboard's «بانتظار سائق», see driverOptions.js). */
  const effectiveDriverId = useCallback(
    (record) => driverIdOfOrder(record, { isAdmin, localDriverId: getDriverId }),
    [getDriverId, isAdmin],
  )

  const searched = useMemo(
    () => filterOrders(orders, filters, { driverIdOf: effectiveDriverId }),
    [orders, filters, effectiveDriverId],
  )
  const tabCounts = useMemo(() => countOrdersByTab(searched), [searched])
  const stageCounts = useMemo(() => countExternalByStage(searched), [searched])
  const displayData = useMemo(
    () => ordersInTab(searched, filters.tab, filters.stage),
    [searched, filters.tab, filters.stage],
  )
  const displayTotal = displayData.length
  const page = clampPage(displayTotal, pageSize, filters.page)
  const statusChoices = useMemo(() => presentOrderStatuses(orders), [orders])
  const filtering = filters.q.trim() !== '' || countAdvancedFilters(filters) > 0

  // ── Rows that just arrived (the list polls; NewOrderAlerts also refreshes it) ───────────────
  const [lastOrders, setLastOrders] = useState(orders)
  const [knownIds, setKnownIds] = useState(() =>
    orders.length ? new Set(orders.map((o) => String(o.id))) : null,
  )
  const [freshIds, setFreshIds] = useState(() => new Set())
  if (orders !== lastOrders) {
    setLastOrders(orders)
    if (orders.length || knownIds) {
      const fresh = newOrderIds(knownIds, orders)
      setKnownIds(new Set(orders.map((o) => String(o.id))))
      if (fresh.size) setFreshIds(fresh)
    }
  }
  useEffect(() => {
    if (!freshIds.size) return undefined
    const timer = setTimeout(() => setFreshIds(new Set()), FRESH_ROW_MS)
    return () => clearTimeout(timer)
  }, [freshIds])

  // ── Drivers ─────────────────────────────────────────────────────────────────────────────────
  /** Pending driver selection per order (`null` = user cleared select; `undefined` = no draft). */
  const [pendingDriverEdits, setPendingDriverEdits] = useState(
    /** @type {Record<string, string | null | undefined>} */ ({}),
  )
  const [assigningOrderId, setAssigningOrderId] = useState(/** @type {string | null} */ (null))
  const [acceptingOrderId, setAcceptingOrderId] = useState(/** @type {string | null} */ (null))
  const [cancellingOrderId, setCancellingOrderId] = useState(/** @type {string | null} */ (null))
  /** The driver list that is open, by `driverPickerKey`: the table's or the phone card's, never both. */
  const [driverPickerFor, setDriverPickerFor] = useState(/** @type {string | null} */ (null))
  const driverSelectRefs = useRef(/** @type {Record<string, { focus?: () => void } | null>} */ ({}))
  // The order whose cancel reason is being asked for.
  const [cancelTarget, setCancelTarget] = useState(/** @type {Record<string, unknown> | null} */ (null))
  const [detailOrder, setDetailOrder] = useState(
    /** @type {{ id: string; record: Record<string, unknown>; deliveryUserId: string | null; driverName: string | null } | null} */ (
      null
    ),
  )

  const pickable = useMemo(
    () => pickableDrivers(apiDrivers, { allowMock: ALLOW_MOCK_DRIVERS }),
    [apiDrivers],
  )
  const driverOptions = useMemo(
    () => buildDriverSelectOptions(apiDrivers, assignments, t, { allowMock: ALLOW_MOCK_DRIVERS }),
    [apiDrivers, assignments, t],
  )

  /**
   * The assigned driver's name and phone: from the driver list (admins), else from the order when
   * the API sends them (see orderDriverFields.js). Null when there is no name to show.
   */
  const driverDisplay = useCallback(
    (record) => {
      const known = { name: record.deliveryUserName, phone: record.deliveryUserPhone }
      if (!isAdmin) return known.name ? { name: known.name, phone: known.phone || '—' } : null
      return resolveAssignedDriver(effectiveDriverId(record), apiDrivers, { allowMock: ALLOW_MOCK_DRIVERS, known })
    },
    [apiDrivers, effectiveDriverId, isAdmin],
  )

  const openOrderDetail = useCallback(
    (record) => {
      const drvId = effectiveDriverId(record)
      const drv = driverDisplay(record)
      setDetailOrder({
        id: String(record.id),
        record: /** @type {Record<string, unknown>} */ (record),
        deliveryUserId: drvId,
        driverName: drv?.name ?? null,
      })
    },
    [driverDisplay, effectiveDriverId],
  )

  const openDriverPicker = useCallback((record, view) => {
    const pickerKey = driverPickerKey(view, record.id)
    setDriverPickerFor(pickerKey)
    driverSelectRefs.current[pickerKey]?.focus?.()
  }, [])

  const handleAcceptOrder = useCallback(
    async (record) => {
      const idKey = String(record.id)
      if (!isRealOrder(record)) return
      try {
        setAcceptingOrderId(idKey)
        await updateOrderStatusForRecord(record, 'confirmed')
        await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
        message.success(t('orders.acceptSuccess'))
      } catch (err) {
        const detail = err && typeof err === 'object' && 'message' in err ? String(err.message) : ''
        message.error(detail ? `${t('orders.acceptError')} ${detail}` : t('orders.acceptError'))
        // The rejection almost always means our cached row is stale (someone/something already
        // moved the order past "pending" on the backend) — refetch so the Accept button
        // disappears instead of staying there and failing the same way on every retry.
        await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
      } finally {
        setAcceptingOrderId(null)
      }
    },
    [t],
  )

  const handleCancelOrder = useCallback(
    async (record, reason) => {
      const idKey = String(record.id)
      if (!isRealOrder(record)) return
      if (!canAdminCancelOrder(record.status)) return
      try {
        setCancellingOrderId(idKey)
        await updateOrderStatusForRecord(record, 'cancelled', reason)
        await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
        message.success(t('orders.cancelSuccess'))
      } catch (err) {
        const detail = err && typeof err === 'object' && 'message' in err ? String(err.message) : ''
        message.error(detail ? `${t('orders.cancelError')} ${detail}` : t('orders.cancelError'))
        // Same rationale as handleAcceptOrder: refetch so a stale row's Cancel button stops
        // retrying a transition the backend has already moved past.
        await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
        throw err
      } finally {
        setCancellingOrderId(null)
      }
    },
    [t],
  )

  const clearPendingDriver = useCallback((idKey) => {
    setPendingDriverEdits((p) => {
      const n = { ...p }
      delete n[idKey]
      return n
    })
  }, [])

  /** Admins only: the select is not offered to sellers. */
  const handleApplyDriver = useCallback(
    async (record) => {
      const idKey = String(record.id)
      const pending = pendingDriverEdits[idKey]
      if (pending === undefined) return

      const saved = effectiveDriverId(record)
      const target = pending === null ? null : String(pending)

      if (String(saved ?? '') === String(target ?? '')) {
        clearPendingDriver(idKey)
        return
      }

      if (target === null || target === '') {
        assign(record.id, null)
        clearPendingDriver(idKey)
        message.success(t('orders.assignClearedLocal'))
        return
      }

      // «إرسال لجميع السائقين» (owner, 2026-12-22): every driver on shift instead of one.
      if (target === SEND_TO_ALL) {
        try {
          setAssigningOrderId(idKey)
          const sent = await sendOrderToAllDrivers(Number(record.id))
          clearPendingDriver(idKey)
          const count = Number(sent?.recipients) || 0
          if (count > 0) message.success(t('orders.sendToAll.sent', { count }))
          else message.warning(t('orders.sendToAll.nobodyOnShift'))
        } catch (err) {
          const detail = err && typeof err === 'object' && 'message' in err ? String(err.message) : ''
          message.error(detail ? `${t('orders.sendToAll.error')} ${detail}` : t('orders.sendToAll.error'))
        } finally {
          setAssigningOrderId(null)
          await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
        }
        return
      }

      const orderNum = Number(record.id)
      const driverNum = Number(target)
      const driverOk = Number.isInteger(driverNum) && driverNum > 0

      if (!isRealOrder(record)) {
        assign(record.id, target)
        clearPendingDriver(idKey)
        message.warning(t('orders.assignDemoLocal'))
        return
      }

      if (!driverOk) {
        message.error(t('orders.assignError'))
        return
      }

      try {
        setAssigningOrderId(idKey)

        // The row's status can be a couple of minutes stale (React Query cache) — another
        // admin action or the driver app itself can move an order past "confirmed" in that
        // window. Re-check the live status right before assigning instead of trusting the
        // cached row, so we can show a clear message and refresh the row locally instead of
        // firing a doomed request and surfacing a raw backend error.
        let liveStatus = null
        try {
          const fresh = await getOrderById(orderNum, record.orderType)
          liveStatus = String(fresh?.status ?? '').toLowerCase() || null
        } catch {
          // If the live check itself fails (network hiccup, etc.), fall through and let the
          // assign call's own error handling report the failure.
        }
        if (liveStatus && !ASSIGN_DRIVER_STATUSES.has(liveStatus)) {
          await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
          message.warning(t('orders.assignStatusChanged', { status: liveStatus }))
          clearPendingDriver(idKey)
          return
        }

        await assignDeliveryOrderForType(orderNum, driverNum, record.orderType)
        assign(record.id, String(driverNum))
        clearPendingDriver(idKey)
        await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
        message.success(t('orders.assignSuccess'))
      } catch (err) {
        const detail = err && typeof err === 'object' && 'message' in err ? String(err.message) : ''
        message.error(detail ? `${t('orders.assignError')} ${detail}` : t('orders.assignError'))
        // The failure may itself be a stale-status race (backend rejected for a reason not
        // caught by the pre-check above) — refresh so the row reflects reality either way.
        await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
      } finally {
        setAssigningOrderId(null)
      }
    },
    [assign, clearPendingDriver, effectiveDriverId, pendingDriverEdits, t],
  )

  // ── Cells ───────────────────────────────────────────────────────────────────────────────────
  const renderThumb = (record) =>
    record.productImageUrl ? (
      <img
        src={record.productImageUrl}
        alt=""
        className="h-10 w-10 shrink-0 rounded-md border border-slate-200 object-cover"
      />
    ) : (
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs text-slate-400">
        —
      </span>
    )

  const renderCoupon = (record) => {
    if (record.progressiveCouponCode) {
      return (
        <Tag color="purple" className="!m-0" title={t('orders.detail.progressiveCoupon')}>
          {record.progressiveCouponCode}
          {record.progressiveTierApplied != null
            ? ` · ${t('orders.detail.progressiveTier')} ${record.progressiveTierApplied}`
            : ''}
        </Tag>
      )
    }
    if (record.couponCode) {
      return (
        <Tag color="blue" className="!m-0">
          {record.couponCode}
        </Tag>
      )
    }
    return null
  }

  /** «الطلب»: image, number, type and source, coupon — what used to be four columns. */
  const renderOrderCell = (record) => {
    const sourceName = record.orderSourceName || record.mallName || record.storeName
    return (
      <div className="flex min-w-0 items-center gap-3">
        {renderThumb(record)}
        <div className="min-w-0 space-y-1">
          <div className="inline-flex flex-wrap items-center gap-2 font-medium text-slate-900">
            {record.number}
            {record.isExternal ? <ExternalOrderTag /> : null}
            {record.isMock ? (
              <Tag color="orange" bordered={false} className="!m-0 !text-[10px]">
                {t('orders.mockBadge')}
              </Tag>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
            <Tag color={record.orderType === 'mall' ? 'purple' : undefined} className="!m-0">
              {orderTypeLabel(record, t)}
            </Tag>
            {sourceName ? <span className="truncate">{sourceName}</span> : null}
            {renderCoupon(record)}
          </div>
          <ScheduledForTag value={record.scheduledFor} />
        </div>
      </div>
    )
  }

  const renderCustomerCell = (record) => (
    <div className="min-w-0">
      <CustomerLink id={record.isMock ? null : record.customerId} name={record.customerName} />
      {record.customerPhone ? (
        // The line keeps the page's alignment; only the number reads left to right.
        <div className="text-xs text-slate-500 tabular-nums">
          <span dir="ltr">{record.customerPhone}</span>
        </div>
      ) : null}
    </div>
  )

  const renderStatusTag = (record) => {
    const key = orderStage(record)
    const label = ORDER_STATUSES.includes(key)
      ? t(stageLabelKey(key, record.isExternal))
      : String(record.status || '').replace(/_/g, ' ') || t('shared.emDash')
    return (
      <Tag color={STATUS_TAG_COLORS[key]} style={{ marginInlineEnd: 0, borderRadius: 999 }}>
        {label}
      </Tag>
    )
  }

  const renderStatusCell = (record) => (
    <div className="space-y-1">
      {renderStatusTag(record)}
      {record.status === 'cancelled' ? <CancellationReasonText order={record} /> : null}
      {showsDeliveryTime(record) ? (
        <div className="text-xs">
          <DeliveryTimeCell order={record} />
        </div>
      ) : null}
    </div>
  )

  /** @param {Record<string, any>} record @param {'table' | 'card'} view */
  const renderDriverCell = (record, view) => {
    const idKey = String(record.id)
    const pickerKey = driverPickerKey(view, record.id)
    const status = String(record.status || '').toLowerCase()
    const savedId = effectiveDriverId(record)

    // Sellers see who has the order, never a picker: only admins can assign.
    if (!isAdmin) {
      const { text, assigned } = sellerDriverText(record, t)
      return (
        <Tooltip title={t('orders.driverAdminOnly')}>
          <div className={assigned ? 'text-sm text-slate-800' : 'text-sm text-slate-400'}>
            {text}
            {assigned && record.deliveryUserPhone ? (
              <div className="text-xs text-slate-500 tabular-nums">
                <span dir="ltr">{record.deliveryUserPhone}</span>
              </div>
            ) : null}
          </div>
        </Tooltip>
      )
    }

    const drv = driverDisplay(record)
    const canAssign = ASSIGN_DRIVER_STATUSES.has(status) && isRealOrder(record)
    const readOnly = Boolean(savedId) && DRIVER_ASSIGNED_READONLY_STATUSES.has(status)

    if ((readOnly || !canAssign) && drv) {
      return (
        <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/90 px-3 py-2">
          <p className="text-sm font-semibold text-slate-900 leading-snug">{drv.name}</p>
          <p className="text-xs text-slate-600 tabular-nums mt-0.5">{drv.phone}</p>
        </div>
      )
    }
    if (!canAssign) {
      return (
        <Tooltip title={isRealOrder(record) ? t('orders.assignNotAllowedStatus') : t('orders.assignDemoLocal')}>
          <span className="text-sm text-slate-400">{t('orders.unassigned')}</span>
        </Tooltip>
      )
    }
    if (!driversLoading && pickable.length === 0) {
      return <span className="text-sm text-slate-500">{t('orders.noDriversAvailable')}</span>
    }

    const pending = pendingDriverEdits[idKey]
    const selectValue = pending !== undefined ? (pending === null ? undefined : pending) : (savedId ?? undefined)
    const dirty = pending !== undefined && String(pending ?? '') !== String(savedId ?? '')
    const offer = offerByOrder.get(idKey)
    return (
      <div className="flex min-w-[180px] max-w-[260px] flex-col items-stretch gap-1" onClick={(e) => e.stopPropagation()} role="presentation">
        <Select
          ref={(node) => {
            driverSelectRefs.current[pickerKey] = node
          }}
          size="small"
          showSearch
          optionFilterProp="label"
          className="w-full"
          placeholder={t('orders.assignDriver')}
          allowClear
          loading={driversLoading}
          open={driverPickerFor === pickerKey}
          onOpenChange={(open) => setDriverPickerFor((current) => driverPickerAfter(current, pickerKey, open))}
          value={selectValue}
          onChange={(v) => {
            setPendingDriverEdits((prev) => ({
              ...prev,
              [idKey]: v === undefined ? null : String(v),
            }))
          }}
          options={driverOptionsFor(record, driverOptions, t)}
        />
        {offer ? (
          <span className="text-xs leading-snug text-amber-700">
            {t(offer.sentToAll ? 'orders.sendToAll.waiting' : 'orders.sendToAll.onOffer', {
              minutes: offer.minutesLeft,
            })}
          </span>
        ) : null}
        {dirty ? (
          <Button
            size="small"
            type="primary"
            block
            loading={assigningOrderId === idKey}
            onClick={() => void handleApplyDriver(record)}
          >
            {t('shared.apply')}
          </Button>
        ) : null}
      </div>
    )
  }

  /** @param {Record<string, any>} record @param {'table' | 'card'} view */
  const renderActionCell = (record, view) => (
    <OrderActionCell
      order={record}
      isAdmin={isAdmin}
      block={view === 'card'}
      accepting={acceptingOrderId === String(record.id)}
      cancelling={cancellingOrderId === String(record.id)}
      onAccept={(r) => void handleAcceptOrder(r)}
      onAssignDriver={(r) => openDriverPicker(r, view)}
      onCancel={setCancelTarget}
      onOpenDetail={openOrderDetail}
    />
  )

  const amountLabel = t(isAdmin ? 'orders.colValue' : 'orders.colDueToYou')
  const columns = [
    {
      title: t('orders.colOrder'),
      key: 'order',
      render: (_, record) => renderOrderCell(record),
    },
    {
      title: t('orders.colCustomer'),
      key: 'customer',
      render: (_, record) => renderCustomerCell(record),
    },
    {
      title: amountLabel,
      dataIndex: 'total',
      key: 'total',
      render: (_, record) => <OrderAmountCell order={record} isAdmin={isAdmin} />,
    },
    {
      title: t('orders.driver'),
      key: 'driver',
      width: 240,
      render: (_, record) => renderDriverCell(record, 'table'),
    },
    {
      // «وقت التسليم» sits under the tag now; the column sorts by it, as its own column did.
      title: t('orders.colStatus'),
      key: 'status',
      width: 190,
      sorter: (a, b) => deliveredAtSortValue(a.deliveredAt) - deliveredAtSortValue(b.deliveredAt),
      showSorterTooltip: { title: t('orders.sortByDeliveredAt') },
      render: (_, record) => renderStatusCell(record),
    },
    {
      title: t('orders.colAction'),
      key: 'action',
      width: 200,
      render: (_, record) => renderActionCell(record, 'table'),
    },
  ]

  const listTitle =
    displayTotal !== orders.length
      ? t('orders.cardTitle', {
          suffix: t('shared.shownOfTotal', { shown: displayTotal, total: orders.length }),
        })
      : t('orders.cardTitle', { suffix: t('shared.count', { count: displayTotal }) })

  const emptyText = filtering
    ? t('orders.empty.filtered')
    : t(`orders.empty.${filters.stage ? 'externalStage' : filters.tab}`)
  const pageRows = displayData.slice((page - 1) * pageSize, page * pageSize)

  const changePage = (p, ps) => {
    if (ps && ps !== pageSize) {
      setPageSize(ps)
      writeOrdersPageSize(ps)
      updateFilters({ page: 1 })
      return
    }
    updateFilters({ page: p }, { push: true })
  }

  return (
    <div className="space-y-6">
      {error ? (
        <Alert
          type="warning"
          title={t('orders.loadErrorTitle')}
          description={
            <Trans
              ns="pages"
              i18nKey="orders.loadErrorDesc"
              values={{ error: String(error) }}
              components={{
                code: <code className="text-xs" />,
                docs: (
                  <a
                    href="https://test.taswouk.com/api/docs"
                    className="text-[#FF7D29]"
                    target="_blank"
                    rel="noreferrer"
                  />
                ),
              }}
            />
          }
          showIcon
          action={
            <Button type="link" size="small" onClick={() => fetchOrders()}>
              {t('shared.retry')}
            </Button>
          }
        />
      ) : null}

      <Card title={listTitle}>
        <Spin spinning={loading}>
          <Tabs
            activeKey={filters.tab}
            onChange={(key) => updateFilters({ tab: key, stage: '' }, { push: true })}
            items={ORDER_TABS.filter((tab) => isAdmin || !tab.external).map((tab) => {
              const count = tabCounts[tab.key] ?? 0
              const highlight = tab.key === 'pending' && count > 0
              return {
                key: tab.key,
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    {t(`orders.tabs.${tab.key}`)}
                    <span
                      className={[
                        'min-w-5 rounded-full px-1.5 text-center text-xs tabular-nums',
                        highlight ? 'bg-[#FF7D29] text-white' : 'bg-slate-100 text-slate-600',
                      ].join(' ')}
                    >
                      {count.toLocaleString()}
                    </span>
                  </span>
                ),
              }
            })}
          />

          {filters.tab === 'external' ? (
            <div
              role="group"
              aria-label={t('orders.externalStage.label')}
              className="mb-4 flex flex-wrap items-center gap-2"
            >
              {['', ...EXTERNAL_STAGES].map((stage) => {
                const active = filters.stage === stage
                return (
                  <Button
                    key={stage || 'all'}
                    shape="round"
                    type={active ? 'primary' : 'default'}
                    aria-pressed={active}
                    onClick={() => updateFilters({ stage }, { push: true })}
                  >
                    {stage ? t(stageLabelKey(stage, true)) : t('orders.externalStage.all')}{' '}
                    <span className="tabular-nums">({stageCounts[stage].toLocaleString()})</span>
                  </Button>
                )
              })}
            </div>
          ) : null}

          <div className="mb-4 flex flex-wrap items-center gap-3">
            <Input.Search
              allowClear
              placeholder={t('orders.searchPlaceholder')}
              value={filters.q}
              onChange={(e) => updateFilters({ q: e.target.value })}
              className="w-full max-w-md"
            />
            <OrdersAdvancedFilters
              filters={filters}
              statuses={statusChoices}
              showDriverFilter={isAdmin}
              onChange={updateFilters}
            />
          </div>

          <p className="hidden text-xs text-slate-500 mb-3 md:block">
            {t('orders.expandHint')} {t('orders.clickRowHint')}
          </p>

          <div className="hidden md:block">
            <Table
              rowKey="id"
              columns={columns}
              dataSource={displayData}
              scroll={DASHBOARD_TABLE_PROPS.scroll}
              sticky={{
                offsetHeader: 0,
                getContainer: () => document.getElementById('dashboard-scroll-container') ?? window,
              }}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} /> }}
              rowClassName={(record) => (freshIds.has(String(record.id)) ? 'orders-row-fresh' : '')}
              onRow={(record) => ({
                onClick: (e) => {
                  const el = /** @type {HTMLElement} */ (e.target)
                  if (el.closest('.ant-table-row-expand-icon, button, .ant-select, a')) return
                  openOrderDetail(record)
                },
                className: 'cursor-pointer hover:bg-slate-50/80',
              })}
              expandable={{
                expandedRowRender: (record) => {
                  const drvId = effectiveDriverId(record)
                  const drv = driverDisplay(record)
                  return (
                    <div className="space-y-3 max-w-4xl">
                      {record.isExternal ? (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                          <span>
                            <span className="text-slate-500">{t('orders.colStore')}: </span>
                            <span className="font-medium text-slate-800">
                              {record.storeName || t('shared.emDash')}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-2 flex-wrap">
                            <span className="text-slate-500">{t('orders.colProduct')}: </span>
                            <ExternalOrderProductCell
                              name={record.primaryProductName}
                              isExternal={record.isExternal}
                            />
                          </span>
                        </div>
                      ) : null}
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="text-slate-500">{t('orders.assignedTo')}</span>
                        {drv ? (
                          <span className="font-medium text-slate-800">
                            {drv.name}
                            <span className="text-slate-400 font-normal text-xs ms-2 tabular-nums">
                              {drv.phone}
                            </span>
                          </span>
                        ) : drvId ? (
                          <span className="font-medium text-slate-800">{t('orders.driverById', { id: drvId })}</span>
                        ) : (
                          <span className="text-slate-400">
                            {isAdmin ? t('orders.unassigned') : t('orders.driverNotAssignedYet')}
                          </span>
                        )}
                      </div>
                      <OrderFulfillmentStepper order={record} />
                    </div>
                  )
                },
              }}
              pagination={buildDashboardPagination({
                page,
                pageSize,
                total: displayTotal,
                showTotal: (total) => t('orders.pagination', { count: total }),
                onChange: changePage,
              })}
              size={DASHBOARD_TABLE_PROPS.size}
            />
          </div>

          <div className="space-y-3 md:hidden">
            {pageRows.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />
            ) : (
              pageRows.map((record) => (
                <article
                  key={record.id}
                  className={[
                    'overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm',
                    freshIds.has(String(record.id)) ? 'orders-row-fresh' : '',
                  ].join(' ')}
                >
                  <div className="h-1 bg-gradient-to-r from-[#FF7D29] via-orange-300 to-amber-200" />
                  <div className="space-y-4 p-4">
                    <div
                      role="button"
                      tabIndex={0}
                      className="flex w-full cursor-pointer items-start justify-between gap-3 rounded-lg text-start outline-none focus-visible:ring-2 focus-visible:ring-[#FF7D29]/35"
                      onClick={() => openOrderDetail(record)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          openOrderDetail(record)
                        }
                      }}
                      aria-label={t('orders.viewDetails')}
                    >
                      {renderOrderCell(record)}
                      <div className="shrink-0">{renderStatusTag(record)}</div>
                    </div>

                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-slate-100 py-3 text-sm">
                      <div className="min-w-0">
                        <dt className="text-xs text-slate-500">{t('orders.colCustomer')}</dt>
                        <dd className="mt-1 truncate font-medium text-slate-800">{renderCustomerCell(record)}</dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-slate-500">{amountLabel}</dt>
                        <dd className="mt-1 font-semibold">
                          <OrderAmountCell order={record} isAdmin={isAdmin} />
                        </dd>
                      </div>
                      {record.status === 'cancelled' || showsDeliveryTime(record) ? (
                        <div className="col-span-2 min-w-0">
                          <dt className="text-xs text-slate-500">
                            {record.status === 'cancelled' ? t('orders.cancellationReason') : t('orders.colDeliveredAt')}
                          </dt>
                          <dd className="mt-1">
                            {record.status === 'cancelled' ? (
                              <CancellationReasonText order={record} />
                            ) : (
                              <DeliveryTimeCell order={record} />
                            )}
                          </dd>
                        </div>
                      ) : null}
                    </dl>

                    <div className="space-y-2">
                      <p className="text-xs font-medium text-slate-500">{t('orders.driver')}</p>
                      {renderDriverCell(record, 'card')}
                    </div>

                    {renderActionCell(record, 'card')}
                  </div>
                </article>
              ))
            )}

            {displayTotal > pageSize ? (
              <div className="flex justify-center pt-2">
                <Pagination
                  simple
                  responsive
                  current={page}
                  pageSize={pageSize}
                  total={displayTotal}
                  showSizeChanger={false}
                  onChange={(p) => changePage(p)}
                />
              </div>
            ) : null}
          </div>
        </Spin>
      </Card>

      <OrderDetailDrawer
        open={Boolean(detailOrder)}
        orderId={detailOrder?.id ?? null}
        previewRecord={detailOrder?.record ?? null}
        deliveryUserId={detailOrder?.deliveryUserId ?? null}
        driverName={detailOrder?.driverName ?? null}
        onClose={() => setDetailOrder(null)}
      />

      <CancelReasonModal
        open={Boolean(cancelTarget)}
        title={t('orders.cancelConfirmTitle')}
        description={
          cancelTarget
            ? t('orders.cancelConfirmDesc', { order: String(cancelTarget.number ?? cancelTarget.id) })
            : undefined
        }
        okText={t('orders.cancelOrder')}
        onSubmit={(reason) => handleCancelOrder(cancelTarget, reason)}
        onClose={() => setCancelTarget(null)}
      />
    </div>
  )
}
