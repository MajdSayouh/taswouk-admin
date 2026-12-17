import assert from 'node:assert/strict'
import test from 'node:test'
import { aggregateOrderLines } from '../src/query/fetchers/orderLineStats.js'
import {
  ATTENTION_LINKS,
  attentionCards,
  mostOrderedProducts,
  quickActions,
  sellerItemFilter,
} from '../src/views/dashboard/dashboardHome.js'
import {
  buildOrdersListParams,
  countAdvancedFilters,
  filterOrders,
  ordersAwaitingDriver,
  ordersInTab,
  parseOrdersListParams,
} from '../src/views/orders/ordersListQuery.js'
import { effectiveDriverId } from '../src/views/orders/driverOptions.js'

// Orders and lines as the API sends them (UnifiedOrderOutSchema / OrderItemOutSchema).
const item = (productId, quantity, extra = {}) => ({
  product_id: productId,
  product_name: `منتج ${productId}`,
  quantity,
  store_id: 1,
  store_name: 'متجر الياسمين',
  ...extra,
})
const apiOrder = (id, status, items = [], extra = {}) => ({ id, status, items, ...extra })
const stats = (orders) => aggregateOrderLines(orders).map((r) => [r.productId ?? r.name, r.quantity, r.orders])

test('«الأكثر طلباً» adds up the quantities of a product across orders', () => {
  assert.deepEqual(
    stats([
      apiOrder(1, 'delivered', [item(100, 2), item(101, 1)]),
      apiOrder(2, 'pending', [item(100, 3)]),
      apiOrder(3, 'preparing', [item(101, 1), item(102, 4)]),
    ]),
    [['100', 5, 2], ['102', 4, 1], ['101', 2, 2]],
  )
})

test('cancelled orders do not count, nor the cancelled store of a split cart', () => {
  assert.deepEqual(
    stats([
      apiOrder(1, 'cancelled', [item(100, 50)]),
      apiOrder(2, 'confirmed', [item(100, 1, { order_id: 21 }), item(101, 7, { order_id: 22 })], {
        stores: [
          { order_id: 21, status: 'confirmed' },
          { order_id: 22, status: 'cancelled' },
        ],
      }),
    ]),
    [['100', 1, 1]],
  )
})

test('a product twice in one order is one order, its quantities added', () => {
  assert.deepEqual(stats([apiOrder(1, 'pending', [item(100, 1), item(100, 2)])]), [['100', 3, 1]])
})

test('ties go to the product in more orders, then by name', () => {
  const rows = aggregateOrderLines([
    apiOrder(1, 'pending', [item(1, 2), item(2, 1), item(3, 1)]),
    apiOrder(2, 'pending', [item(2, 1)]),
  ])
  assert.deepEqual(rows.map((r) => r.productId), ['2', '1', '3'])
  assert.deepEqual(mostOrderedProducts(rows, { limit: 2 }).map((r) => r.productId), ['2', '1'])
})

test('lines without a product id count by name; nameless, empty and bad lines are skipped', () => {
  assert.deepEqual(
    stats([
      apiOrder(1, 'pending', [item(null, 2, { product_name: 'منتج عالمي' }), item(null, 1, { product_name: '' }), item(7, 0), null]),
      apiOrder(2, 'pending', [item(null, 1, { product_name: 'منتج عالمي' }), item(8, -2)]),
      apiOrder(3, 'pending'),
      null,
    ]),
    [['منتج عالمي', 3, 2]],
  )
  assert.deepEqual(aggregateOrderLines(undefined), [])
})

test('a seller only sees their own products', () => {
  const rows = aggregateOrderLines([
    apiOrder(1, 'pending', [item(100, 1), item(200, 9, { store_id: 2 }), item(300, 2)]),
  ])
  const keep = sellerItemFilter([{ id: '100', storeId: '1' }])
  // 300 is not in the (paged) product list, but it is from the seller's store.
  assert.deepEqual(mostOrderedProducts(rows, { keep }).map((r) => r.productId), ['300', '100'])
  assert.deepEqual(mostOrderedProducts(rows, { keep: sellerItemFilter([]) }), [])
})

const order = (id, status, extra = {}) => ({ id: String(id), number: `ORD-${id}`, status, ...extra })

test('admins get four cards, sellers only «طلبات جديدة»', () => {
  const counts = { pendingOrders: 3, awaitingDriver: 2, moderation: undefined, externalInvoices: -1 }
  assert.deepEqual(
    attentionCards({ isAdmin: true, counts, loading: { moderation: true } }).map((c) => [c.key, c.count, c.loading, c.to]),
    [
      ['pendingOrders', 3, false, '/orders?status=pending'],
      ['awaitingDriver', 2, false, '/orders?status=in_progress&statuses=confirmed&driver=none'],
      ['moderation', 0, true, '/moderation'],
      ['externalInvoices', 0, false, '/external-invoices'],
    ],
  )
  assert.deepEqual(attentionCards({ isAdmin: false, counts }).map((c) => c.key), ['pendingOrders'])
})

test('quick actions follow who may use each page', () => {
  assert.deepEqual(quickActions(false).map((a) => a.to), ['/products/create', '/stores/create', '/coupons/create'])
  assert.deepEqual(quickActions(true).map((a) => a.to), [
    '/products/create', '/stores/create', '/coupons/create', '/notifications/send', '/merchants',
  ])
})

test('the driver on an order: the API\'s, else an admin\'s own assign; sellers ignore the local copy', () => {
  const local = (id) => ({ 2: '71' })[id] ?? null
  assert.equal(effectiveDriverId({ id: 1, deliveryUserId: 72 }, { isAdmin: false }), '72')
  assert.equal(effectiveDriverId({ id: 2 }, { isAdmin: true, localDriverId: local }), '71')
  assert.equal(effectiveDriverId({ id: 2 }, { isAdmin: false, localDriverId: local }), null)
  assert.equal(effectiveDriverId({ id: 3, deliveryUserId: ' ' }, { isAdmin: true, localDriverId: local }), null)
})

test('«بانتظار سائق»: the card\'s number is exactly what its link opens on the orders page', () => {
  const orders = [
    order(1, 'confirmed'),
    order(2, 'confirmed'), // assigned in this browser
    order(3, 'confirmed', { deliveryUserId: 71 }),
    order(4, 'preparing'),
    order(5, 'pending'),
    order(6, 'confirmed', { customerName: 'ليلى' }),
    order(7, 'cancelled'),
  ]
  const local = (id) => ({ 2: '72' })[id] ?? null
  const driverIdOf = (o) => effectiveDriverId(o, { isAdmin: true, localDriverId: local })

  const count = ordersAwaitingDriver(orders, driverIdOf).length
  assert.equal(count, 2)

  const filters = parseOrdersListParams(new URLSearchParams(ATTENTION_LINKS.awaitingDriver.split('?')[1]))
  const shown = ordersInTab(filterOrders(orders, filters, { driverIdOf }), filters.tab)
  assert.deepEqual(shown.map((o) => o.id), ['1', '6'])
  assert.equal(shown.length, count)
})

test('«طلبات جديدة»: the card\'s link opens the pending orders', () => {
  const orders = [order(1, 'pending'), order(2, 'confirmed'), order(3, 'pending')]
  const filters = parseOrdersListParams(new URLSearchParams(ATTENTION_LINKS.pendingOrders.split('?')[1]))
  assert.equal(ordersInTab(filterOrders(orders, filters), filters.tab).length, 2)
})

test('the «بدون سائق» filter goes in the link and counts as an advanced filter', () => {
  const f = parseOrdersListParams(new URLSearchParams('driver=none'))
  assert.equal(f.driver, 'none')
  assert.equal(countAdvancedFilters(f), 1)
  assert.equal(buildOrdersListParams(f).toString(), 'driver=none')
  assert.equal(parseOrdersListParams(new URLSearchParams('driver=whatever')).driver, '')
})
