// Side drawer: an order's full details, in tabs — «ملخص» (who, where, status, driver, steps),
// «المنتجات» (lines, suppliers), «الدفع والتعديلات» (amounts, invoice, extras, deposits) and
// «التتبع والملاحظات» (map, change log). Same content and actions as the old modal, grouped.
// Opens from the end side; the live map opens it from the start side without a mask, so the map
// stays in view and keeps updating.
import { cloneElement, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Drawer, Descriptions, Grid, Table, Tabs, Tag, Spin, Alert, Button, Dropdown, Popconfirm, Tooltip, message } from 'antd'
import { DeleteOutlined, DownOutlined, EditOutlined, PlusOutlined, WalletOutlined } from '@ant-design/icons'
import { DeliveryTimeCell } from './DeliveryTimeCell.jsx'
import {
  getOrderById,
  getDeliveryAssignments,
  getOrderSupplierSources,
  removeOrderItems,
  updateOrderStatus,
} from '../../services/orderService.js'
import { queryClient } from '../../query/queryClient.js'
import { listAdminUsersByRole } from '../../services/adminService.js'
import { deliveryUserDisplayName } from '../../viewmodels/useDriversViewModel.js'
import { queryKeys } from '../../query/queryKeys.js'
import { useAuthStore, isAdminRole } from '../../store/authStore.js'
import { normalizeOrderDetail, extractDriverLocation, coordsFromLatLng } from '../../utils/orderDetail.js'
import { cancellationReasons } from '../../utils/cancellationReason.js'
import { contractBreakdown } from '../../utils/orderContract.js'
import { buildOrderItemProductUrl } from '../../utils/publicSiteLinks.js'
import { normalizeSupplierSources } from '../../utils/supplierSources.js'
import { ProductTableThumbnail } from '../products/ProductTableThumbnail.jsx'
import { OrderTrackingMap } from '../maps/OrderTrackingMap.jsx'
import { AssignmentRouteMap } from '../maps/AssignmentRouteMap.jsx'
import { OrderFulfillmentStepper } from './OrderFulfillmentStepper.jsx'
import { orderStage, stageLabelKey } from '../../utils/orderFulfillment.js'
import { OrderDeliveryStatusButton } from './OrderDeliveryStatusButton.jsx'
import { CancelReasonModal } from './CancelReasonModal.jsx'
import { AddOrderItemsModal } from './AddOrderItemsModal.jsx'
import { RecordDepositModal } from './RecordDepositModal.jsx'
import { DeliveryFeeModal } from './DeliveryFeeModal.jsx'
import { AddAdjustmentModal } from './AddAdjustmentModal.jsx'
import { OrderAdjustmentsPanel } from './OrderAdjustmentsPanel.jsx'
import { OrderDepositsPanel } from './OrderDepositsPanel.jsx'
import { CustomerLink } from '../customers/CustomerLink.jsx'
import { ExternalOrderTag } from './ExternalOrderTag.jsx'
import { ExternalOrderProductCell } from './ExternalOrderProductCell.jsx'
import { ExternalInvoicePanel } from './ExternalInvoicePanel.jsx'
import { OrderChangeNotesPanel } from './OrderChangeNotesPanel.jsx'
import { localNoteParts } from '../../utils/orderChangeNotes.js'
import { rowsEmptiedByRemoval } from '../../utils/adminCancelReason.js'
import { addableParts } from '../../utils/orderAddItems.js'
import { depositParts } from '../../utils/orderDeposits.js'
import { deliveryFeeParts, deliveryFeeSum } from '../../utils/orderDeliveryFee.js'
import { adjustmentParts, adjustmentSum, signedMoney } from '../../utils/orderAdjustments.js'
import { customerNotes, DELIVERY_INSTRUCTIONS } from '../../utils/customerNotes.js'
import { customerWalletPath } from '../../utils/customerWallet.js'

function buildMockDetailPayload(record) {
  return {
    id: record?.id ?? 'mock',
    store_name: 'Demo Store',
    customer_name: record?.customerName ?? 'Demo Customer',
    customer_phone: record?.customerPhone ?? '+963 900 000 000',
    status: record?.status ?? 'preparing',
    subtotal: Number(record?.total ?? 0),
    discount_amount: 0,
    discount_percent: 0,
    total: Number(record?.total ?? 0),
    address_text: 'Demo address — Homs',
    latitude: 34.732,
    longitude: 36.714,
    driver_latitude: 34.728,
    driver_longitude: 36.708,
    delivery_user_id: record?.deliveryUserId ?? 'drv-1',
    items: [
      {
        product_name: 'Demo product',
        product_price: Number(record?.total ?? 0),
        quantity: 1,
        line_total: Number(record?.total ?? 0),
      },
    ],
    created_at: record?.createdAt ?? new Date().toISOString(),
    isMock: true,
  }
}


// A line can come off an order until it is delivered — the backend's rule too.
const ITEM_REMOVABLE_STATUSES = new Set(['pending', 'confirmed', 'preparing', 'out_for_delivery'])

function errorDetail(err) {
  return err && typeof err === 'object' && 'message' in err ? String(err.message) : ''
}

function normalizeUserDirectory(data) {
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.users)) return data.users
  if (Array.isArray(data?.results)) return data.results
  if (Array.isArray(data?.items)) return data.items
  return []
}

function phoneFromUser(user) {
  if (!user || typeof user !== 'object') return ''
  return String(
    user.phone ??
      user.phone_number ??
      user.mobile ??
      user.profile?.phone ??
      user.profile?.phone_number ??
      '',
  ).trim()
}

/**
 * @param {{
 *   open: boolean
 *   orderId: string | null
 *   previewRecord?: Record<string, unknown> | null
 *   deliveryUserId?: string | null
 *   driverName?: string | null
 *   onClose: () => void
 *   placement?: 'end' | 'start' — the side it slides in from (end: left in Arabic, right in English)
 *   mask?: boolean — false leaves the page behind usable (the live map)
 * }} props
 */
export function OrderDetailDrawer({
  open,
  orderId,
  previewRecord = null,
  deliveryUserId,
  driverName,
  onClose,
  placement = 'end',
  mask = true,
}) {
  const { t, i18n } = useTranslation('pages')
  const screens = Grid.useBreakpoint()
  // Ant Design places drawers by physical side, so the logical one is picked by language.
  const endSide = i18n.language?.startsWith('ar') ? 'left' : 'right'
  const startSide = endSide === 'left' ? 'right' : 'left'
  // One column reads best in a side panel; the labels take less room on a phone.
  const descriptionLabelStyle = { width: screens.md ? 170 : 112 }
  const user = useAuthStore((state) => state.user)
  const isAdmin = Boolean(user && isAdminRole(user.role))
  const [selectedItemKeys, setSelectedItemKeys] = useState([])
  const [removing, setRemoving] = useState(false)
  // A cancel waiting for the admin's reason: a store dropped from the cart, or lines whose
  // removal empties their store row (which cancels it).
  const [cancelAsk, setCancelAsk] = useState(
    /** @type {{ part: Record<string, unknown> } | { items: Record<string, unknown>[], emptied: string[] } | null} */ (null),
  )
  // «إضافة صنف»: the store row the add dialog is open for. Kept after closing so the dialog's
  // title does not change while it fades out.
  const [addTarget, setAddTarget] = useState(/** @type {{ orderId: number, storeName: string } | null} */ (null))
  const [addOpen, setAddOpen] = useState(false)
  // «تسجيل عربون»: the store row the deposit dialog is open for, kept the same way.
  const [depositTarget, setDepositTarget] = useState(/** @type {{ orderId: number, storeName: string } | null} */ (null))
  const [depositOpen, setDepositOpen] = useState(false)
  // «قيمة التوصيل»: the store row the fee dialog is open for, kept the same way.
  const [feeTarget, setFeeTarget] = useState(/** @type {{ orderId: number, storeName: string } | null} */ (null))
  const [feeOpen, setFeeOpen] = useState(false)
  // «مبلغ إضافي»: the store row the add dialog is open for, kept the same way.
  const [adjustTarget, setAdjustTarget] = useState(/** @type {{ orderId: number, storeName: string } | null} */ (null))
  const [adjustOpen, setAdjustOpen] = useState(false)

  const isMockPreview = Boolean(previewRecord?.isMock)
  const numericId = orderId != null ? Number(orderId) : NaN
  const canFetch = open && !isMockPreview && Number.isInteger(numericId) && numericId > 0

  const previewOrderType = previewRecord?.orderType ?? previewRecord?.order_type ?? undefined

  const detailQuery = useQuery({
    queryKey: queryKeys.orders.detail(orderId, previewOrderType),
    queryFn: async () => {
      const raw = await getOrderById(numericId, previewOrderType)
      return normalizeOrderDetail(raw)
    },
    enabled: canFetch,
  })

  const assignmentQuery = useQuery({
    queryKey: [...queryKeys.orders.all(), 'assignment', orderId, previewOrderType ?? ''],
    queryFn: async () => {
      const list = await getDeliveryAssignments()
      const rows = Array.isArray(list) ? list : []
      // Store and mall order ids are separate sequences, so the same id can name two
      // orders — match the kind too when it is known.
      const kind = previewOrderType === 'mall' ? 'mall' : previewOrderType === 'store' ? 'store' : null
      return (
        rows.find(
          (row) =>
            String(row?.order_id ?? row?.orderId) === String(orderId) &&
            (!kind || !row?.order_kind || row.order_kind === kind),
        ) ?? null
      )
    },
    enabled: canFetch,
    refetchInterval: open ? 15_000 : false,
  })

  const mockDetail = useMemo(() => {
    if (!isMockPreview || !open) return null
    return normalizeOrderDetail(buildMockDetailPayload(previewRecord))
  }, [isMockPreview, open, previewRecord])

  const detail = isMockPreview ? mockDetail : detailQuery.data
  const assignment = assignmentQuery.data
  // «رسم الاشتراك»: the backend sends it to the admin only; null hides every fee column/row.
  const contract = useMemo(() => contractBreakdown(detail), [detail])
  const showContract = contract != null
  // Why the customer cancelled — also the backend's to send to the admin only.
  const cancelReasons = useMemo(() => cancellationReasons(detail), [detail])
  // «ملاحظات العميل»: what the customer wrote or chose at checkout.
  const notes = useMemo(() => customerNotes(detail), [detail])

  // Only store lines carry `order_id`, so a mall order (whose id may collide with an
  // unrelated store order) never asks.
  const storeRowId = detail?.items?.find((item) => item.orderId != null)?.orderId ?? null
  const supplierSourcesQuery = useQuery({
    queryKey: queryKeys.orders.supplierSources(storeRowId),
    queryFn: () => getOrderSupplierSources(Number(storeRowId)),
    enabled: canFetch && isAdmin && storeRowId != null,
    retry: false,
  })
  const supplierSources = useMemo(
    () => normalizeSupplierSources(supplierSourcesQuery.data),
    [supplierSourcesQuery.data],
  )

  // The route endpoint is admin-only; everyone else keeps the destination-only map.
  const routeAssignmentId =
    user && isAdminRole(user.role) && assignment?.assignment_id != null ? assignment.assignment_id : null
  const previewCustomerPhone = String(previewRecord?.customerPhone ?? '').trim()
  const knownCustomerPhone = detail?.customerPhone || previewCustomerPhone

  const customerDirectoryQuery = useQuery({
    queryKey: queryKeys.adminUsers.byRole('CUSTOMER'),
    queryFn: ({ signal }) => listAdminUsersByRole('CUSTOMER', { signal }),
    enabled:
      open &&
      !isMockPreview &&
      Boolean(user && isAdminRole(user.role)) &&
      !knownCustomerPhone &&
      detail?.customerId != null,
    staleTime: 5 * 60_000,
    retry: false,
  })

  const customerPhone = useMemo(() => {
    if (knownCustomerPhone) return knownCustomerPhone
    const customerId = detail?.customerId
    if (customerId == null) return ''
    const customer = normalizeUserDirectory(customerDirectoryQuery.data).find(
      (candidate) => String(candidate?.id ?? candidate?.user_id ?? candidate?.pk ?? '') === String(customerId),
    )
    return phoneFromUser(customer)
  }, [knownCustomerPhone, detail?.customerId, customerDirectoryQuery.data])

  const effectiveDriverId =
    detail?.deliveryUserId ?? deliveryUserId ?? (assignment?.delivery_user_id != null ? String(assignment.delivery_user_id) : null)

  // Fall back to resolving the driver's name ourselves (instead of relying solely on the
  // `driverName` prop, which the orders list only fills in when its own driver directory
  // happens to already be loaded) so the detail view doesn't fall back to "Driver #{id}".
  const driverDirectoryQuery = useQuery({
    queryKey: queryKeys.adminUsers.byRole('DELIVERY'),
    queryFn: ({ signal }) => listAdminUsersByRole('DELIVERY', { signal }),
    enabled:
      open &&
      !isMockPreview &&
      Boolean(user && isAdminRole(user.role)) &&
      !driverName &&
      effectiveDriverId != null,
    staleTime: 5 * 60_000,
    retry: false,
  })

  // The name the API sent with the order, if any (see query/fetchers/orderDriverFields.js): the only
  // way a seller can learn it, since the driver list is admin only.
  const orderDriverName = previewRecord?.deliveryUserName ? String(previewRecord.deliveryUserName) : null

  const resolvedDriverName = useMemo(() => {
    if (driverName) return driverName
    if (orderDriverName) return orderDriverName
    if (effectiveDriverId == null) return null
    const driver = normalizeUserDirectory(driverDirectoryQuery.data).find(
      (candidate) => String(candidate?.id ?? candidate?.user_id ?? candidate?.pk ?? '') === String(effectiveDriverId),
    )
    return driver ? deliveryUserDisplayName(driver) : null
  }, [driverName, orderDriverName, effectiveDriverId, driverDirectoryQuery.data])

  const driverLocation = useMemo(() => {
    if (detail?.driverLocation) return detail.driverLocation
    if (assignment) {
      const fromAssignment = extractDriverLocation(assignment)
      if (fromAssignment) return fromAssignment
    }
    return null
  }, [detail?.driverLocation, assignment])

  const destination = useMemo(() => {
    if (detail?.destination) return detail.destination
    if (assignment) return coordsFromLatLng(assignment)
    return null
  }, [detail?.destination, assignment])

  // Which lines the admin may take off: a store line (it has its own id) whose
  // store part has not been delivered or cancelled yet.
  const removableItemKeys = useMemo(() => {
    if (!isAdmin || isMockPreview || !detail) return new Set()
    const storeParts = new Map(
      (detail.parts ?? [])
        .filter((part) => part.orderType === 'store' && part.orderId != null)
        .map((part) => [String(part.orderId), part]),
    )
    return new Set(
      detail.items
        .filter((item) => {
          if (item.itemId == null || item.orderId == null) return false
          const status = storeParts.get(String(item.orderId))?.status ?? detail.status
          return ITEM_REMOVABLE_STATUSES.has(status)
        })
        .map((item) => item.key),
    )
  }, [isAdmin, isMockPreview, detail])

  // The store parts the admin may add lines to (pending, confirmed or preparing; line ids; not
  // an outside-shop order). Each is addressed by its own row id, as removal is.
  const addParts = useMemo(
    () => (isMockPreview ? [] : addableParts(detail, { isAdmin })),
    [isMockPreview, detail, isAdmin],
  )
  const addableRowIds = new Set(addParts.map((part) => String(part.orderId)))
  const openAddItems = (part) => {
    setAddTarget(part)
    setAddOpen(true)
  }

  // «العربون»: the same store parts, in every status; a deposit is recorded only while the part
  // is confirmed or preparing (`canRecord`), and never on an outside-shop or legacy mall row.
  const depositPartList = useMemo(
    () => (isMockPreview ? [] : depositParts(detail, { isAdmin })),
    [isMockPreview, detail, isAdmin],
  )
  const recordParts = depositPartList.filter((part) => part.canRecord)
  const depositByRowId = new Map(depositPartList.map((part) => [String(part.orderId), part]))
  const openRecordDeposit = (part) => {
    setDepositTarget({ orderId: part.orderId, storeName: part.storeName })
    setDepositOpen(true)
  }
  // What is due on that row now, read again after every refresh; 0 once it has left the
  // stages that take a deposit.
  const depositTargetDue =
    depositTarget != null
      ? (recordParts.find((part) => part.orderId === depositTarget.orderId)?.remaining ?? 0)
      : 0

  // «قيمة التوصيل» (owner, 2026-12-12): each store row's fee, inside `total`; the admin writes it
  // before delivery, on local stores (`canEdit`, the server's answer).
  const feeParts = useMemo(
    () => (isMockPreview ? [] : deliveryFeeParts(detail, { isAdmin })),
    [isMockPreview, detail, isAdmin],
  )
  const openDeliveryFee = (part) => {
    setFeeTarget({ orderId: part.orderId, storeName: part.storeName })
    setFeeOpen(true)
  }
  // Read again after every refresh, so the dialog starts from the fee the server holds.
  const feeTargetPart = feeTarget != null ? feeParts.find((part) => part.orderId === feeTarget.orderId) : null

  // «مبلغ إضافي» (owner, 2026-12-13): amounts on each store row's e-invoice for what was changed
  // with the customer's consent, inside `total`; written and voided before delivery, on local
  // stores (`canEdit`, the server's answer).
  const adjustParts = useMemo(
    () => (isMockPreview ? [] : adjustmentParts(detail, { isAdmin })),
    [isMockPreview, detail, isAdmin],
  )
  const openAddAdjustment = (part) => {
    setAdjustTarget({ orderId: part.orderId, storeName: part.storeName })
    setAdjustOpen(true)
  }
  // Read again after every refresh, so the preview starts from what is due now.
  const adjustTargetPart =
    adjustTarget != null ? adjustParts.find((part) => part.orderId === adjustTarget.orderId) : null
  const adjustTotal = adjustmentSum(adjustParts)

  const refreshOrders = () => queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })

  // Selected lines may span several stores, and each store is its own row on the
  // backend — so one request per store. `reason` is the admin's, asked when the
  // removal empties a row. Answers whether every request went through.
  const handleRemoveItems = async (items, reason) => {
    const byOrder = new Map()
    for (const item of items) {
      const key = String(item.orderId)
      byOrder.set(key, [...(byOrder.get(key) ?? []), Number(item.itemId)])
    }
    setRemoving(true)
    try {
      for (const [orderKey, itemIds] of byOrder) {
        await removeOrderItems(Number(orderKey), itemIds, reason)
      }
      message.success(t('orders.detail.removeItemsSuccess', { count: items.length }))
      setSelectedItemKeys([])
      return true
    } catch (err) {
      const detailText = errorDetail(err)
      message.error(
        detailText ? `${t('orders.detail.removeItemsError')} ${detailText}` : t('orders.detail.removeItemsError'),
      )
      return false
    } finally {
      await refreshOrders()
      setRemoving(false)
    }
  }

  // Drops one store from a split cart: its part is cancelled (stock, coupon and
  // wallet returned) and the other stores carry on. Works for legacy mall parts
  // too, which have no line ids to remove one by one.
  const handleRemovePart = async (part, reason) => {
    setRemoving(true)
    try {
      await updateOrderStatus(Number(part.orderId), 'cancelled', part.orderType, reason)
      message.success(t('orders.detail.removeStoreSuccess', { store: part.sellerName }))
      setSelectedItemKeys([])
      return true
    } catch (err) {
      const detailText = errorDetail(err)
      message.error(
        detailText ? `${t('orders.detail.removeStoreError')} ${detailText}` : t('orders.detail.removeStoreError'),
      )
      return false
    } finally {
      await refreshOrders()
      setRemoving(false)
    }
  }

  // Wraps a remove button: a plain confirmation, or — when the lines are all that is left of
  // their store row, so removing them cancels it — the cancel reason dialog instead.
  const removeItemsControl = (items, button) => {
    const emptied = rowsEmptiedByRemoval(detail?.items ?? [], items)
    if (emptied.length > 0) {
      return cloneElement(button, { onClick: () => setCancelAsk({ items, emptied }) })
    }
    return (
      <Popconfirm
        title={t('orders.detail.removeItemsConfirm', { count: items.length })}
        description={t('orders.detail.removeItemsDesc')}
        okText={t('orders.detail.removeItems')}
        okButtonProps={{ danger: true }}
        onConfirm={() => handleRemoveItems(items)}
      >
        {button}
      </Popconfirm>
    )
  }

  // What the reason dialog says: dropping a store, emptying the whole order, or emptying
  // some stores of a split cart.
  const cancelAskText = (() => {
    if (!cancelAsk) return null
    if ('part' in cancelAsk) {
      return {
        title: t('orders.detail.removeStoreConfirm', { store: cancelAsk.part.sellerName }),
        description: t('orders.detail.removeStoreDesc'),
        okText: t('orders.detail.removeStore'),
      }
    }
    const parts = detail?.parts ?? []
    const stores = parts
      .filter((part) => part.orderId != null && cancelAsk.emptied.includes(String(part.orderId)))
      .map((part) => part.sellerName || t('shared.emDash'))
    return {
      title:
        parts.length <= 1 || stores.length === 0
          ? t('orders.detail.removeAllItemsConfirm')
          : t('orders.detail.removeItemsCancelsStore', { stores: stores.join('، ') }),
      description: t('orders.detail.removeItemsDesc'),
      okText: t('orders.detail.removeItems'),
    }
  })()

  const statusLabel = detail?.status
    ? t(stageLabelKey(orderStage(detail), detail.isExternal), { defaultValue: detail.status })
    : '—'

  const itemColumns = useMemo(
    () => [
      {
        title: t('orders.detail.colProduct'),
        dataIndex: 'productName',
        key: 'productName',
        render: (value, row) => {
          // Internal product first; external-store items (no product_id) fall back to the
          // direct link the backend gives us to the item on the external site.
          const productUrl =
            buildOrderItemProductUrl({
              orderType: detail?.orderType,
              mallId: detail?.mallId,
              productId: row.productId,
            }) || row.productExternalUrl || ''
          const thumbnail = row.productImageUrl ? (
            <ProductTableThumbnail
              storagePath={row.productImageUrl}
              productId={row.productId}
              size={44}
            />
          ) : (
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-400">
              —
            </span>
          )
          const content = (
            <>
              {thumbnail}
              <span className="flex min-w-0 flex-col gap-0.5">
                <ExternalOrderProductCell
                  name={value}
                  isExternal={Boolean(detail?.isExternal)}
                />
                {row.feeExempt ? (
                  <Tag color="green" className="!m-0 self-start">
                    {t('feeExempt.tag')}
                  </Tag>
                ) : null}
                {row.note ? (
                  <span className="whitespace-pre-wrap break-words text-xs font-medium text-amber-800" dir="auto">
                    {t('orders.customerNote.itemNote', { note: row.note })}
                  </span>
                ) : null}
              </span>
            </>
          )
          return productUrl ? (
            <a
              href={productUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('orders.detail.openProduct', { name: value })}
              className="flex min-w-[190px] items-center gap-3 rounded transition-colors hover:text-[#FF7D29] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7D29]"
            >
              {content}
            </a>
          ) : (
            <div className="flex min-w-[190px] items-center gap-3">{content}</div>
          )
        },
      },
      {
        title: t('orders.detail.colQty'),
        dataIndex: 'quantity',
        key: 'quantity',
        width: 72,
        align: 'center',
      },
      ...(showContract
        ? [
            {
              title: t('orders.detail.colStorePrice'),
              dataIndex: 'storePrice',
              key: 'storePrice',
              width: 110,
              render: (v) => (
                <span className="tabular-nums text-slate-600">
                  {v == null ? t('shared.emDash') : Number(v).toFixed(2)}
                </span>
              ),
            },
          ]
        : []),
      {
        title: showContract ? t('orders.detail.colCustomerPrice') : t('orders.detail.colPrice'),
        dataIndex: 'productPrice',
        key: 'productPrice',
        width: showContract ? 110 : 100,
        render: (v) => <span className="tabular-nums">{Number(v).toFixed(2)}</span>,
      },
      {
        title: t('orders.detail.colLineTotal'),
        dataIndex: 'lineTotal',
        key: 'lineTotal',
        width: 110,
        render: (v) => <span className="tabular-nums font-medium">{Number(v).toFixed(2)}</span>,
      },
      ...(supplierSources.byItemId.size > 0
        ? [
            {
              title: t('orders.detail.supplierColumn'),
              key: 'supplierLink',
              width: 110,
              render: (_value, row) => {
                const url = supplierSources.byItemId.get(String(row.itemId))
                return url ? (
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    {t('orders.detail.supplierOpenProduct')}
                  </a>
                ) : (
                  t('shared.emDash')
                )
              },
            },
          ]
        : []),
      ...(removableItemKeys.size > 0
        ? [
            {
              title: '',
              key: 'actions',
              width: 56,
              align: 'center',
              render: (_value, row) =>
                removableItemKeys.has(row.key)
                  ? removeItemsControl(
                      [row],
                      <Button
                        type="text"
                        danger
                        size="small"
                        icon={<DeleteOutlined />}
                        disabled={removing}
                        aria-label={t('orders.detail.removeItemAria', { name: row.productName })}
                      />,
                    )
                  : null,
            },
          ]
        : []),
    ],
    // The handlers are recreated each render but only read state already listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, detail?.isExternal, detail?.orderType, detail?.mallId, detail?.items, removableItemKeys, removing, supplierSources, showContract],
  )

  // «تغييرات الطلب» (owner, 2026-12-03): one log per local store row — admin only, as the API is.
  const changeNoteParts = useMemo(
    () => (isAdmin && !isMockPreview ? localNoteParts(detail) : []),
    [isAdmin, isMockPreview, detail],
  )

  const selectedItems = (detail?.items ?? []).filter(
    (item) => selectedItemKeys.includes(item.key) && removableItemKeys.has(item.key),
  )

  const mapLegend = (
    <div className="flex flex-wrap gap-4 text-xs text-slate-600 mb-2">
      <span className="inline-flex items-center gap-1.5">
        <span className="w-2.5 h-2.5 rounded-full bg-blue-600 border border-white shadow" />
        {t('orders.detail.legendDestination')}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="w-2.5 h-2.5 rounded-full bg-orange-600 border border-white shadow" />
        {t('orders.detail.legendDriver')}
      </span>
    </div>
  )

  return (
    <Drawer
      title={
        detail ? (
          <span className="inline-flex items-center gap-2 flex-wrap">
            {t('orders.detail.title', { order: detail.number })}
            {detail.isExternal ? <ExternalOrderTag /> : null}
          </span>
        ) : (
          t('orders.detail.titleLoading')
        )
      }
      open={open}
      onClose={onClose}
      placement={placement === 'start' ? startSide : endSide}
      size={screens.md ? 720 : '100%'}
      mask={mask}
      destroyOnHidden
      styles={{ body: { paddingTop: 4 } }}
    >
      {!isMockPreview && detailQuery.isLoading ? (
        <div className="py-12 flex justify-center">
          <Spin />
        </div>
      ) : (!isMockPreview && detailQuery.isError) || !detail ? (
        <Alert type="error" showIcon message={t('orders.detail.loadError')} />
      ) : (
        <Tabs
          // A new order starts on its summary, also when the drawer stays open (live map).
          key={`${orderId ?? ''}`}
          defaultActiveKey="summary"
          items={[
            {
              key: 'summary',
              label: t('orders.detail.tabs.summary'),
              children: (
                <div className="flex flex-col gap-5">
                  {cancelReasons.length > 0 ? (
                    <Alert
                      type="error"
                      showIcon
                      title={t('orders.cancellationReason')}
                      description={cancelReasons.map(({ reason, sellers }) => (
                        <div key={reason} className="whitespace-pre-wrap break-words" dir="auto">
                          {sellers.length > 0 ? (
                            <span className="font-medium">{sellers.join('، ')}: </span>
                          ) : null}
                          {reason}
                        </div>
                      ))}
                    />
                  ) : null}

                  <Descriptions bordered size="small" column={1} styles={{ label: descriptionLabelStyle }}>
                    <Descriptions.Item label={t('orders.detail.store')}>
                      <span className="inline-flex items-center gap-2 flex-wrap">
                        <Tag color={detail.orderType === 'mall' ? 'purple' : undefined} className="!m-0">
                          {detail.orderType === 'mall'
                            ? t('orders.orderTypes.mall')
                            : detail.isExternal
                              ? t('orders.orderTypes.external')
                              : detail.orderType === 'store'
                                ? t('orders.orderTypes.store')
                                : detail.orderType || t('shared.emDash')}
                        </Tag>
                        {detail.orderSourceName || t('shared.emDash')}
                        {detail.isExternal ? <ExternalOrderTag /> : null}
                      </span>
                    </Descriptions.Item>
                    <Descriptions.Item label={t('orders.detail.customer')}>
                      <CustomerLink
                        id={isMockPreview ? null : detail.customerId}
                        name={detail.customerName}
                        onClick={onClose}
                      />
                    </Descriptions.Item>
                    <Descriptions.Item label={t('orders.detail.customerPhone')}>
                      {customerPhone ? (
                        <span className="select-text" dir="ltr">
                          {customerPhone}
                        </span>
                      ) : customerDirectoryQuery.isFetching ? (
                        <Spin size="small" />
                      ) : (
                        t('shared.emDash')
                      )}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('orders.detail.status')}>
                      <Tag>{statusLabel}</Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label={t('orders.detail.created')}>
                      {detail.createdAt
                        ? new Date(detail.createdAt).toLocaleString()
                        : t('shared.emDash')}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('orders.colDeliveredAt')}>
                      <DeliveryTimeCell order={detail} />
                    </Descriptions.Item>
                    <Descriptions.Item label={t('orders.detail.address')} span="filled">
                      {detail.addressText}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('orders.customerNote.label')} span="filled">
                      {notes.any ? (
                        <div className="space-y-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-slate-900">
                          {notes.note ? (
                            <p className="!m-0 whitespace-pre-wrap break-words font-medium" dir="auto">
                              {notes.note}
                            </p>
                          ) : null}
                          {notes.deliveryInstruction ? (
                            <p className="!m-0 text-sm">
                              <span className="text-slate-600">{t('orders.customerNote.instructionLabel')}: </span>
                              <Tag color="orange" className="!m-0">
                                {DELIVERY_INSTRUCTIONS.includes(notes.deliveryInstruction)
                                  ? t(`orders.customerNote.instruction.${notes.deliveryInstruction}`)
                                  : notes.deliveryInstruction}
                              </Tag>
                            </p>
                          ) : null}
                          {notes.items.length > 0 ? (
                            <div className="text-sm">
                              <span className="text-slate-600">{t('orders.customerNote.itemsLabel')}:</span>
                              <ul className="!m-0 list-disc ps-5">
                                {notes.items.map((item) => (
                                  <li key={item.key} className="whitespace-pre-wrap break-words" dir="auto">
                                    <span className="font-medium">{item.productName || t('shared.emDash')}</span>: {item.note}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-slate-500">{t('orders.customerNote.none')}</span>
                      )}
                    </Descriptions.Item>
                    {Array.isArray(detail.parts) && detail.parts.length > 1 ? (
                      // One basket, several sellers: the lines below are all of them
                      // together, so say who owns what and where each one has reached.
                      // Accepting the order accepts every part at once.
                      <Descriptions.Item label={t('orders.detail.sellers')} span="filled">
                        <span className="flex flex-wrap items-center gap-2">
                          {detail.parts.map((part) => (
                            <Tag key={part.orderId ?? part.sellerName} className="!m-0 inline-flex items-center gap-1">
                              {part.sellerName || t('shared.emDash')} ·{' '}
                              {part.total.toFixed(2)} SYP ·{' '}
                              {(part.depositAmount ?? 0) > 0 ? (
                                <>
                                  <span className="text-emerald-700">
                                    {t('orders.deposits.tagAmount', { amount: part.depositAmount.toFixed(2) })}
                                  </span>{' '}
                                  ·{' '}
                                </>
                              ) : null}
                              {t(`orders.status.${part.status}`, { defaultValue: part.status })}
                              {part.orderId != null && addableRowIds.has(String(part.orderId)) ? (
                                <Tooltip title={t('orders.addItems.actionTo', { store: part.sellerName })}>
                                  <Button
                                    type="text"
                                    size="small"
                                    icon={<PlusOutlined />}
                                    disabled={removing}
                                    aria-label={t('orders.addItems.actionTo', { store: part.sellerName })}
                                    onClick={() =>
                                      openAddItems({ orderId: Number(part.orderId), storeName: part.sellerName })
                                    }
                                  />
                                </Tooltip>
                              ) : null}
                              {isAdmin && !isMockPreview && part.orderId != null && ITEM_REMOVABLE_STATUSES.has(part.status) ? (
                                <Button
                                  type="text"
                                  danger
                                  size="small"
                                  icon={<DeleteOutlined />}
                                  disabled={removing}
                                  aria-label={t('orders.detail.removeStoreAria', { store: part.sellerName })}
                                  onClick={() => setCancelAsk({ part })}
                                />
                              ) : null}
                            </Tag>
                          ))}
                        </span>
                      </Descriptions.Item>
                    ) : null}
                    <Descriptions.Item label={t('orders.driver')} span="filled">
                      {effectiveDriverId ? (
                        resolvedDriverName ? (
                          resolvedDriverName
                        ) : driverDirectoryQuery.isFetching ? (
                          <Spin size="small" />
                        ) : isAdmin ? (
                          t('orders.driverOrphan', { id: effectiveDriverId })
                        ) : (
                          t('orders.driverById', { id: effectiveDriverId })
                        )
                      ) : resolvedDriverName ? (
                        resolvedDriverName
                      ) : isAdmin ? (
                        t('orders.unassigned')
                      ) : (
                        t('orders.driverNotAssignedYet')
                      )}
                    </Descriptions.Item>
                  </Descriptions>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h4 className="text-sm font-semibold text-slate-800">{t('orders.detail.fulfillment')}</h4>
                      <OrderDeliveryStatusButton order={detail} />
                    </div>
                    <OrderFulfillmentStepper order={detail} />
                  </div>
                </div>
              ),
            },
            {
              key: 'items',
              label: `${t('orders.detail.tabs.items')} (${detail.items.length})`,
              children: (
                <div className="flex flex-col gap-5">
                  {supplierSourcesQuery.isError ? (
                    <Alert type="warning" showIcon message={t('orders.detail.supplierLoadError')} />
                  ) : null}
                  {supplierSources.stores.length > 0 ? (
                    <div>
                      <h4 className="text-sm font-semibold text-slate-800 mb-2">{t('orders.detail.supplierTitle')}</h4>
                      <Alert type="info" showIcon className="!mb-2" message={t('orders.detail.supplierHint')} />
                      <ul className="space-y-1 text-sm">
                        {supplierSources.stores.map((store) => (
                          <li key={store.storeId} className="flex flex-wrap items-center gap-3">
                            <span className="font-medium">{store.storeName}</span>
                            {store.whatsappUrl ? (
                              <a href={store.whatsappUrl} target="_blank" rel="noopener noreferrer" dir="ltr">
                                {t('orders.detail.supplierWhatsapp')}: {store.whatsapp}
                              </a>
                            ) : (
                              <span className="text-slate-500">{t('orders.detail.supplierNoWhatsapp')}</span>
                            )}
                            {store.storeUrl ? (
                              <a href={store.storeUrl} target="_blank" rel="noopener noreferrer">
                                {t('orders.detail.supplierOpenStore')}
                              </a>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h4 className="text-sm font-semibold text-slate-800">{t('orders.detail.items')}</h4>
                      <div className="flex flex-wrap items-center gap-2">
                        {selectedItems.length > 0
                          ? removeItemsControl(
                              selectedItems,
                              <Button danger size="small" icon={<DeleteOutlined />} loading={removing}>
                                {t('orders.detail.removeSelected', { count: selectedItems.length })}
                              </Button>,
                            )
                          : null}
                        {addParts.length === 1 && (detail.parts?.length ?? 0) <= 1 ? (
                          <Button size="small" icon={<PlusOutlined />} disabled={removing} onClick={() => openAddItems(addParts[0])}>
                            {t('orders.addItems.action')}
                          </Button>
                        ) : addParts.length > 0 ? (
                          // A split cart: each store is its own row, so the admin picks which one.
                          <Dropdown
                            trigger={['click']}
                            disabled={removing}
                            menu={{
                              items: addParts.map((part) => ({
                                key: String(part.orderId),
                                label: t('orders.addItems.actionTo', { store: part.storeName || t('shared.emDash') }),
                              })),
                              onClick: ({ key }) => {
                                const part = addParts.find((candidate) => String(candidate.orderId) === key)
                                if (part) openAddItems(part)
                              },
                            }}
                          >
                            <Button size="small" icon={<PlusOutlined />}>
                              {t('orders.addItems.action')} <DownOutlined />
                            </Button>
                          </Dropdown>
                        ) : null}
                        {recordParts.length === 1 && (detail.parts?.length ?? 0) <= 1 ? (
                          <Button
                            size="small"
                            icon={<WalletOutlined />}
                            disabled={removing}
                            onClick={() => openRecordDeposit(recordParts[0])}
                          >
                            {t('orders.deposits.action')}
                          </Button>
                        ) : recordParts.length > 0 ? (
                          // A split cart: the deposit goes on one store's row, picked as for «إضافة صنف».
                          <Dropdown
                            trigger={['click']}
                            disabled={removing}
                            menu={{
                              items: recordParts.map((part) => ({
                                key: String(part.orderId),
                                label: t('orders.deposits.actionTo', { store: part.storeName || t('shared.emDash') }),
                              })),
                              onClick: ({ key }) => {
                                const part = depositByRowId.get(key)
                                if (part) openRecordDeposit(part)
                              },
                            }}
                          >
                            <Button size="small" icon={<WalletOutlined />}>
                              {t('orders.deposits.action')} <DownOutlined />
                            </Button>
                          </Dropdown>
                        ) : null}
                      </div>
                    </div>
                    <Table
                      size="small"
                      rowKey="key"
                      pagination={false}
                      dataSource={detail.items}
                      columns={itemColumns}
                      rowSelection={
                        removableItemKeys.size > 0
                          ? {
                              selectedRowKeys: selectedItemKeys,
                              onChange: (keys) => setSelectedItemKeys(keys),
                              getCheckboxProps: (row) => ({ disabled: !removableItemKeys.has(row.key) || removing }),
                            }
                          : undefined
                      }
                      expandable={
                        detail.items.some((i) => i.variantSku || i.variantAttributes)
                          ? {
                              expandedRowRender: (row) => (
                                <div className="text-xs text-slate-600 space-y-1">
                                  {row.variantSku ? (
                                    <p>
                                      {t('orders.detail.sku')}: {row.variantSku}
                                    </p>
                                  ) : null}
                                  {row.variantAttributes ? <p>{row.variantAttributes}</p> : null}
                                </div>
                              ),
                              rowExpandable: (row) => Boolean(row.variantSku || row.variantAttributes),
                            }
                          : undefined
                      }
                    />
                  </div>
                </div>
              ),
            },
            {
              key: 'payment',
              label: t('orders.detail.tabs.payment'),
              children: (
                <div className="flex flex-col gap-5">
                  <Descriptions bordered size="small" column={1} styles={{ label: descriptionLabelStyle }}>
                    <Descriptions.Item label={t('orders.detail.subtotal')}>
                      {detail.subtotal.toFixed(2)} SYP
                    </Descriptions.Item>
                    <Descriptions.Item label={t('orders.detail.discount')}>
                      {detail.discountAmount > 0 || detail.couponCode ? (
                        <>
                          {detail.discountAmount.toFixed(2)} SYP
                          {detail.discountPercent > 0 ? ` (${detail.discountPercent}%)` : ''}
                          {detail.couponCode ? (
                            <Tag color="blue" className="ms-1.5">
                              {t('orders.detail.coupon')}: {detail.couponCode}
                            </Tag>
                          ) : null}
                        </>
                      ) : (
                        t('orders.detail.noDiscount')
                      )}
                    </Descriptions.Item>
                    {detail.progressiveCouponCode ? (
                      <Descriptions.Item label={t('orders.detail.progressiveCoupon')} span="filled">
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <Tag color="purple">{detail.progressiveCouponCode}</Tag>
                          {detail.progressiveTierApplied != null ? (
                            <span className="text-slate-700">
                              {t('orders.detail.progressiveTier')}: {detail.progressiveTierApplied}
                            </span>
                          ) : null}
                          <span className="text-slate-700">
                            {t('orders.detail.progressiveDiscount')}:{' '}
                            <span className="font-medium">
                              {detail.progressiveDiscountApplied.toFixed(2)} SYP
                            </span>
                          </span>
                        </span>
                      </Descriptions.Item>
                    ) : null}
                    {detail.walletAmountApplied > 0 ? (
                      // «رصيد التطبيق» (owner, 2026-12-15): the customer's Taswouk balance, not cash —
                      // linked, for the admin, to where that balance came from.
                      <Descriptions.Item label={t('orders.detail.walletAmount')} span="filled">
                        {isAdmin && !isMockPreview && customerWalletPath(detail.customerId) ? (
                          <Link
                            to={customerWalletPath(detail.customerId)}
                            title={t('customer.walletOpen')}
                            className="inline-flex items-center gap-1 font-semibold text-[#FF7D29] hover:underline"
                            onClick={(e) => {
                              // A new tab leaves the drawer open here.
                              if (!e.ctrlKey && !e.metaKey && !e.shiftKey) onClose?.()
                            }}
                          >
                            <WalletOutlined />
                            <span className="tabular-nums" dir="ltr">
                              {detail.walletAmountApplied.toFixed(2)} SYP
                            </span>
                          </Link>
                        ) : (
                          <span className="font-semibold tabular-nums" dir="ltr">
                            {detail.walletAmountApplied.toFixed(2)} SYP
                          </span>
                        )}
                        <span className="block text-xs text-slate-500">{t('orders.detail.walletAmountHint')}</span>
                      </Descriptions.Item>
                    ) : null}
                    {feeParts.length > 0 ? (
                      <Descriptions.Item label={t('orders.deliveryFee.label')} span="filled">
                        <span className="flex flex-wrap items-center gap-2">
                          {feeParts.length > 1 ? (
                            feeParts.map((part) => (
                              <Tag key={part.orderId} className="!m-0 inline-flex items-center gap-1">
                                {part.storeName || t('shared.emDash')}: {part.fee.toFixed(2)} SYP
                                {part.canEdit ? (
                                  <Tooltip title={t('orders.deliveryFee.editTo', { store: part.storeName || t('shared.emDash') })}>
                                    <Button
                                      type="text"
                                      size="small"
                                      icon={<EditOutlined />}
                                      aria-label={t('orders.deliveryFee.editTo', { store: part.storeName || t('shared.emDash') })}
                                      onClick={() => openDeliveryFee(part)}
                                    />
                                  </Tooltip>
                                ) : null}
                              </Tag>
                            ))
                          ) : (
                            <>
                              <span className="font-semibold">{feeParts[0].fee.toFixed(2)} SYP</span>
                              {feeParts[0].canEdit ? (
                                <Button
                                  type="link"
                                  size="small"
                                  icon={<EditOutlined />}
                                  className="!px-0"
                                  onClick={() => openDeliveryFee(feeParts[0])}
                                >
                                  {t('orders.deliveryFee.edit')}
                                </Button>
                              ) : null}
                            </>
                          )}
                          {feeParts.length > 1 ? (
                            <span className="text-slate-700">
                              {t('orders.deliveryFee.sum', { amount: deliveryFeeSum(feeParts).toFixed(2) })}
                            </span>
                          ) : null}
                        </span>
                        <span className="block text-xs text-slate-500">{t('orders.deliveryFee.rowHint')}</span>
                      </Descriptions.Item>
                    ) : null}
                    {adjustParts.length > 0 ? (
                      <Descriptions.Item label={t('orders.adjustments.label')} span="filled">
                        <span className="flex flex-wrap items-center gap-2">
                          <span
                            className={`font-semibold tabular-nums ${adjustTotal < 0 ? 'text-red-700' : 'text-slate-900'}`}
                            dir="ltr"
                          >
                            {signedMoney(adjustTotal)} SYP
                          </span>
                          {adjustParts
                            .filter((part) => part.canEdit)
                            .map((part) => (
                              <Button
                                key={part.orderId}
                                type="link"
                                size="small"
                                icon={<PlusOutlined />}
                                className="!px-0"
                                disabled={removing}
                                onClick={() => openAddAdjustment(part)}
                              >
                                {adjustParts.length > 1
                                  ? t('orders.adjustments.actionTo', { store: part.storeName || t('shared.emDash') })
                                  : t('orders.adjustments.action')}
                              </Button>
                            ))}
                        </span>
                        <span className="block text-xs text-slate-500">{t('orders.adjustments.rowHint')}</span>
                      </Descriptions.Item>
                    ) : null}
                    <Descriptions.Item label={t('orders.detail.total')} span="filled">
                      <span className="font-semibold text-slate-900">{detail.total.toFixed(2)} SYP</span>
                    </Descriptions.Item>
                    {showContract ? (
                      <>
                        <Descriptions.Item label={t('orders.detail.contractPercent')} span="filled">
                          <span className="flex flex-wrap items-center gap-2">
                            {contract.stores.map((store) => (
                              <Tag
                                key={store.key}
                                color={store.feeMode === 'merchant' ? 'blue' : 'gold'}
                                className="!m-0"
                              >
                                {contract.stores.length > 1 ? `${store.name || t('shared.emDash')}: ` : ''}
                                {store.percent}% · {t(`stores.feeMode.${store.feeMode}Short`)}
                              </Tag>
                            ))}
                          </span>
                        </Descriptions.Item>
                        {contract.merchantFee > 0 ? (
                          <Descriptions.Item label={t('orders.detail.merchantFee')} span="filled">
                            {contract.stores.length > 1 ? (
                              <span className="flex flex-wrap items-center gap-2">
                                {contract.stores
                                  .filter((store) => store.merchantFee > 0)
                                  .map((store) => (
                                    <Tag key={store.key} className="!m-0">
                                      {store.name || t('shared.emDash')}: {store.merchantFee.toFixed(2)} SYP
                                    </Tag>
                                  ))}
                              </span>
                            ) : (
                              <span className="font-semibold">{contract.merchantFee.toFixed(2)} SYP</span>
                            )}
                            <span className="block text-xs text-slate-500">
                              {t('orders.detail.merchantFeeHint')}
                            </span>
                          </Descriptions.Item>
                        ) : null}
                        <Descriptions.Item label={t('orders.detail.invoicePayStore')} span="filled">
                          {contract.stores.length > 1 ? (
                            <span className="flex flex-wrap items-center gap-2">
                              {contract.stores.map((store) => (
                                <Tag key={store.key} color="blue" className="!m-0">
                                  {store.name || t('shared.emDash')}:{' '}
                                  {(store.storeTotal ?? 0).toFixed(2)} SYP
                                </Tag>
                              ))}
                            </span>
                          ) : (
                            <span className="font-semibold text-blue-700">
                              {contract.storeDue.toFixed(2)} SYP
                            </span>
                          )}
                          <span className="block text-xs text-slate-500">
                            {t('orders.detail.invoicePayStoreHint')}
                          </span>
                        </Descriptions.Item>
                        <Descriptions.Item label={t('orders.detail.invoiceCustomerDue')}>
                          <span className="font-semibold text-emerald-700">
                            {detail.total.toFixed(2)} SYP
                          </span>
                          <span className="block text-xs text-slate-500">
                            {t('orders.detail.invoiceCustomerDueHint')}
                          </span>
                        </Descriptions.Item>
                        <Descriptions.Item label={t('orders.detail.contractAmount')}>
                          <span className="font-semibold text-amber-700">
                            {contract.amount.toFixed(2)} SYP
                          </span>
                          <span className="block text-xs text-slate-500">
                            {t('orders.detail.contractAmountHint')}
                          </span>
                        </Descriptions.Item>
                      </>
                    ) : null}
                  </Descriptions>

                  {detail.isExternal && isAdmin && !isMockPreview ? (
                    <div>
                      <h4 className="text-sm font-semibold text-slate-800 mb-2">
                        {t('externalInvoices.sectionTitle')}
                      </h4>
                      <ExternalInvoicePanel orderId={detail.parts[0]?.orderId ?? numericId} />
                    </div>
                  ) : null}

                  {adjustParts.length > 0 ? (
                    <div className="space-y-3">
                      {adjustParts.map((part) => (
                        <OrderAdjustmentsPanel
                          key={part.orderId}
                          part={part}
                          showStoreName={(detail.parts?.length ?? 0) > 1}
                          disabled={removing}
                          onAdd={openAddAdjustment}
                        />
                      ))}
                    </div>
                  ) : null}

                  {depositPartList.length > 0 ? (
                    // Each part hides itself when it has no deposit and cannot take one now; with none
                    // left, `empty:hidden` drops the wrapper too.
                    <div className="space-y-3 empty:hidden">
                      {depositPartList.map((part) => (
                        <OrderDepositsPanel
                          key={part.orderId}
                          part={part}
                          isAdmin={isAdmin}
                          showStoreName={(detail.parts?.length ?? 0) > 1}
                          disabled={removing}
                          onRecord={openRecordDeposit}
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              ),
            },
            {
              key: 'tracking',
              label: t('orders.detail.tabs.tracking'),
              children: (
                <div className="flex flex-col gap-5">
                  {routeAssignmentId != null ? (
                    <div>
                      <h4 className="text-sm font-semibold text-slate-800 mb-2">{t('orders.detail.mapTitle')}</h4>
                      <AssignmentRouteMap assignmentId={routeAssignmentId} enabled={open} height={300} />
                    </div>
                  ) : (
                    <div>
                      <h4 className="text-sm font-semibold text-slate-800 mb-2">{t('orders.detail.mapTitle')}</h4>
                      {mapLegend}
                      <OrderTrackingMap
                        destination={destination}
                        driver={driverLocation}
                        destinationLabel={t('orders.detail.legendDestination')}
                        driverLabel={t('orders.detail.legendDriver')}
                        height={300}
                      />
                      {!destination && !driverLocation ? (
                        <p className="text-xs text-slate-500 mt-2">{t('orders.detail.noCoordinates')}</p>
                      ) : null}
                      {effectiveDriverId && !driverLocation ? (
                        <p className="text-xs text-amber-700 mt-2">{t('orders.detail.driverLocationUnavailable')}</p>
                      ) : null}
                    </div>
                  )}

                  {changeNoteParts.length > 0 ? (
                    <div>
                      <h4 className="text-sm font-semibold text-slate-800 mb-1">{t('orderChanges.sectionTitle')}</h4>
                      <p className="text-xs text-slate-500 mb-2">{t('orderChanges.sectionHint')}</p>
                      <div className="space-y-4">
                        {changeNoteParts.map((part) => (
                          <OrderChangeNotesPanel
                            key={part.orderId}
                            orderId={part.orderId}
                            storeName={part.storeName}
                            showStoreName={changeNoteParts.length > 1}
                          />
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      )}

      <CancelReasonModal
        open={Boolean(cancelAsk)}
        title={cancelAskText?.title ?? ''}
        description={cancelAskText?.description}
        okText={cancelAskText?.okText ?? ''}
        onSubmit={(reason) =>
          cancelAsk && 'part' in cancelAsk
            ? handleRemovePart(cancelAsk.part, reason)
            : handleRemoveItems(cancelAsk?.items ?? [], reason)
        }
        onClose={() => setCancelAsk(null)}
      />
      <AddOrderItemsModal
        open={addOpen}
        orderId={addTarget?.orderId ?? null}
        storeName={(detail?.parts?.length ?? 0) > 1 ? addTarget?.storeName ?? '' : ''}
        onClose={() => setAddOpen(false)}
      />
      <RecordDepositModal
        open={depositOpen}
        orderId={depositTarget?.orderId ?? null}
        storeName={(detail?.parts?.length ?? 0) > 1 ? depositTarget?.storeName ?? '' : ''}
        maxAmount={depositTargetDue}
        onClose={() => setDepositOpen(false)}
      />
      <DeliveryFeeModal
        key={feeTarget?.orderId ?? 'none'}
        open={feeOpen}
        orderId={feeTarget?.orderId ?? null}
        storeName={feeParts.length > 1 ? feeTarget?.storeName ?? '' : ''}
        currentFee={feeTargetPart?.fee ?? 0}
        total={feeTargetPart?.total ?? 0}
        onClose={() => setFeeOpen(false)}
      />
      <AddAdjustmentModal
        key={`adjust-${adjustTarget?.orderId ?? 'none'}`}
        open={adjustOpen}
        orderId={adjustTarget?.orderId ?? null}
        storeName={adjustParts.length > 1 ? adjustTarget?.storeName ?? '' : ''}
        total={adjustTargetPart?.total ?? 0}
        onClose={() => setAdjustOpen(false)}
      />
    </Drawer>
  )
}
