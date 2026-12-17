import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DEFAULT_ORDERS_PAGE_SIZE,
  ORDERS_PAGE_SIZE_KEY,
  ORDER_STATUSES,
  buildOrdersListParams,
  clampPage,
  countAdvancedFilters,
  countOrdersByTab,
  filterOrders,
  newOrderIds,
  ordersInTab,
  parseOrdersListParams,
  presentOrderStatuses,
  readOrdersPageSize,
  writeOrdersPageSize,
} from '../src/views/orders/ordersListQuery.js'
import { getOrderActions, isRealOrder } from '../src/views/orders/orderNextAction.js'
import {
  buildDriverSelectOptions,
  pickableDrivers,
  resolveAssignedDriver,
  sellerDriverText,
} from '../src/views/orders/driverOptions.js'
import { orderDriverFromApi } from '../src/query/fetchers/orderDriverFields.js'

const order = (id, status, extra = {}) => ({
  id: String(id),
  number: `ORD-${id}`,
  customerName: 'سارة',
  customerPhone: '0933000000',
  total: 210000,
  status,
  ...extra,
})

const ORDERS = [
  order(1, 'pending'),
  order(2, 'confirmed', { customerName: 'أحمد', customerPhone: '0944123456', total: 99000 }),
  order(3, 'preparing'),
  order(4, 'out_for_delivery'),
  order(5, 'delivered'),
  order(6, 'cancelled', { cancellationReason: 'الزبون غيّر رأيه' }),
  order(7, 'delivered', { storeName: 'متجر الياسمين' }),
]

const NO_FILTERS = parseOrdersListParams(new URLSearchParams())

test('the link: an empty one is the plain list', () => {
  assert.deepEqual(NO_FILTERS, {
    tab: 'all', q: '', statuses: [], order: '', customer: '', total: '', driver: '', page: 1,
  })
  assert.equal(buildOrdersListParams(NO_FILTERS).toString(), '')
})

test('the link: every filter goes in and comes back out', () => {
  const filters = {
    tab: 'pending', q: 'سارة', statuses: ['confirmed', 'preparing'], order: '500', customer: 'أحمد', total: '99', driver: 'none', page: 3,
  }
  const params = buildOrdersListParams(filters)
  assert.equal(params.get('status'), 'pending')
  assert.equal(params.get('statuses'), 'confirmed,preparing')
  assert.deepEqual(parseOrdersListParams(new URLSearchParams(params.toString())), filters)
})

test('the link: the dashboard\'s «?status=pending» opens the «جديد» tab', () => {
  assert.equal(parseOrdersListParams(new URLSearchParams('status=pending')).tab, 'pending')
  assert.equal(parseOrdersListParams(new URLSearchParams('status=PENDING')).tab, 'pending')
})

test('the link: nonsense falls back to the defaults', () => {
  const f = parseOrdersListParams(new URLSearchParams('status=nope&page=-4&statuses=,pending,,PENDING'))
  assert.equal(f.tab, 'all')
  assert.equal(f.page, 1)
  assert.deepEqual(f.statuses, ['pending'])
  assert.equal(parseOrdersListParams(new URLSearchParams('page=abc')).page, 1)
})

test('tabs split the orders as the old count cards did, and their counts add up', () => {
  assert.deepEqual(countOrdersByTab(ORDERS), { all: 7, pending: 1, in_progress: 3, delivered: 2, cancelled: 1 })
  assert.deepEqual(ordersInTab(ORDERS, 'in_progress').map((o) => o.status), ['confirmed', 'preparing', 'out_for_delivery'])
  assert.equal(ordersInTab(ORDERS, 'all').length, ORDERS.length)
  assert.equal(ordersInTab(ORDERS, 'unknown').length, ORDERS.length)
})

test('one search box: order number, customer name, customer phone, amount', () => {
  const ids = (q) => filterOrders(ORDERS, { ...NO_FILTERS, q }).map((o) => o.id)
  assert.deepEqual(ids('ORD-3'), ['3'])
  assert.deepEqual(ids('أحمد'), ['2'])
  assert.deepEqual(ids('0944123'), ['2'])
  assert.deepEqual(ids('99000'), ['2'])
  // What it found before still works: store, cancellation reason.
  assert.deepEqual(ids('الياسمين'), ['7'])
  assert.deepEqual(ids('غيّر رأيه'), ['6'])
  assert.equal(ids('').length, ORDERS.length)
})

test('«فلاتر متقدمة»: statuses, order number, customer, amount', () => {
  const ids = (extra) => filterOrders(ORDERS, { ...NO_FILTERS, ...extra }).map((o) => o.id)
  assert.deepEqual(ids({ statuses: ['preparing', 'cancelled'] }), ['3', '6'])
  assert.deepEqual(ids({ order: 'ord-5' }), ['5'])
  assert.deepEqual(ids({ customer: 'أحمد' }), ['2'])
  assert.deepEqual(ids({ total: '990' }), ['2'])
  assert.equal(countAdvancedFilters({ ...NO_FILTERS, statuses: ['pending'], total: '9' }), 2)
  assert.equal(countAdvancedFilters({ ...NO_FILTERS, q: 'x' }), 0)
})

test('the status filter offers the statuses in the data, like the old one', () => {
  assert.deepEqual(presentOrderStatuses([order(1, 'delivered'), order(2, 'pending')]), ['pending', 'delivered'])
  assert.deepEqual(presentOrderStatuses([]), ORDER_STATUSES)
  assert.deepEqual(presentOrderStatuses([order(1, 'weird')]), ORDER_STATUSES)
})

test('a page past the end goes to the last page', () => {
  assert.equal(clampPage(120, 50, 9), 3)
  assert.equal(clampPage(0, 50, 2), 1)
  assert.equal(clampPage(30, 10, 2), 2)
})

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) }
}

test('the page size the admin picked is remembered', () => {
  const storage = memoryStorage()
  assert.equal(readOrdersPageSize(storage), DEFAULT_ORDERS_PAGE_SIZE)
  writeOrdersPageSize(20, storage)
  assert.equal(readOrdersPageSize(storage), 20)
  writeOrdersPageSize(7, storage)
  assert.equal(readOrdersPageSize(storage), 20)
  assert.equal(readOrdersPageSize(memoryStorage({ [ORDERS_PAGE_SIZE_KEY]: '999' })), DEFAULT_ORDERS_PAGE_SIZE)
  const blocked = { getItem() { throw new Error('denied') }, setItem() { throw new Error('quota') } }
  assert.equal(readOrdersPageSize(blocked), DEFAULT_ORDERS_PAGE_SIZE)
  assert.doesNotThrow(() => writeOrdersPageSize(10, blocked))
})

test('only orders that arrive after the page opened are flashed', () => {
  assert.deepEqual([...newOrderIds(null, ORDERS)], [])
  const before = new Set(['1', '2'])
  assert.deepEqual([...newOrderIds(before, [order(1, 'pending'), order(9, 'pending')])], ['9'])
})

test('the next action follows the order\'s status', () => {
  const admin = (status) => getOrderActions(order(10, status), { isAdmin: true })
  assert.deepEqual(admin('pending'), { primary: 'accept', menu: ['details', 'cancel'] })
  assert.deepEqual(admin('confirmed'), { primary: 'assignDriver', menu: ['details', 'deliverDirect', 'cancel'] })
  assert.deepEqual(admin('preparing'), { primary: 'out_for_delivery', menu: ['details', 'deliverDirect'] })
  assert.deepEqual(admin('out_for_delivery'), { primary: 'delivered', menu: ['details'] })
  assert.deepEqual(admin('delivered'), { primary: 'details', menu: [] })
  assert.deepEqual(admin('cancelled'), { primary: 'details', menu: [] })
})

test('sellers accept new orders, and do not get the admin-only steps', () => {
  const seller = (status) => getOrderActions(order(10, status), { isAdmin: false })
  assert.deepEqual(seller('pending'), { primary: 'accept', menu: ['details'] })
  for (const status of ['confirmed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled']) {
    assert.deepEqual(seller(status), { primary: 'details', menu: [] }, status)
  }
})

test('a demo row only offers its details', () => {
  assert.equal(isRealOrder({ id: 'demo-1' }), false)
  assert.equal(isRealOrder({ id: '12', isMock: true }), false)
  assert.equal(isRealOrder({ id: '12' }), true)
  assert.deepEqual(getOrderActions({ id: 'demo-1', status: 'pending' }, { isAdmin: true }), { primary: 'details', menu: [] })
})

const t = (key, values) => (values ? `${key}:${JSON.stringify(values)}` : key)
const API_DRIVERS = [
  { id: '71', name: 'سامر', phone: '0944', active: true, available: true },
  { id: '72', name: 'علي', phone: '0955', active: true, available: false },
  { id: '73', name: 'رامي', phone: '0966', active: false, available: true },
]

test('in production, no drivers from the API means no driver to pick', () => {
  assert.deepEqual(pickableDrivers([], { allowMock: false }), [])
  assert.deepEqual(pickableDrivers([]), [])
  assert.deepEqual(buildDriverSelectOptions([], {}, t, { allowMock: false }), [])
  // Never a demo name, even for an id a demo driver once had in this browser.
  const options = buildDriverSelectOptions([], { 5: 'drv-1' }, t, { allowMock: false })
  assert.deepEqual(options.map((o) => o.label), ['orders.driverOrphan:{"id":"drv-1"}'])
  assert.deepEqual(resolveAssignedDriver('drv-1', [], { allowMock: false }), { name: '#drv-1', phone: '—' })
})

test('in development, the demo drivers fill an empty list', () => {
  const names = pickableDrivers([], { allowMock: true }).map((d) => d.name)
  assert.ok(names.length > 0)
  assert.equal(resolveAssignedDriver('drv-1', [], { allowMock: true }).name, names[0])
})

test('API drivers come first; the busy and the disabled cannot be picked', () => {
  for (const allowMock of [true, false]) {
    const options = buildDriverSelectOptions(API_DRIVERS, {}, t, { allowMock })
    assert.deepEqual(
      options.map((o) => [o.value, o.disabled]),
      [['73', true], ['71', false], ['72', true]],
    )
  }
  assert.deepEqual(resolveAssignedDriver(71, API_DRIVERS), { name: 'سامر', phone: '0944' })
  assert.equal(resolveAssignedDriver(null, API_DRIVERS), null)
})

test('the driver the API sends with an order, in whichever shape it comes', () => {
  assert.deepEqual(orderDriverFromApi({}), { id: null, name: null, phone: null })
  assert.deepEqual(orderDriverFromApi(null), { id: null, name: null, phone: null })
  assert.deepEqual(orderDriverFromApi({ delivery_user_id: 71 }), { id: '71', name: null, phone: null })
  assert.deepEqual(
    orderDriverFromApi({ delivery_user: { id: 71, first_name: 'سامر', last_name: 'حداد', phone: '0944' } }),
    { id: '71', name: 'سامر حداد', phone: '0944' },
  )
  assert.deepEqual(
    orderDriverFromApi({ delivery_user_id: 72, delivery_user_name: ' علي ', delivery_user_phone: '0955' }),
    { id: '72', name: 'علي', phone: '0955' },
  )
  assert.equal(orderDriverFromApi({ driver_name: 'رامي', delivery_user_name: '' }).name, 'رامي')
})

test('a seller sees the driver\'s name when it comes, else the id, else «لم يُعيَّن سائق بعد»', () => {
  assert.deepEqual(sellerDriverText({ deliveryUserId: '71', deliveryUserName: 'سامر حداد' }, t), { text: 'سامر حداد', assigned: true })
  assert.deepEqual(sellerDriverText({ deliveryUserId: '71' }, t), { text: 'orders.driverById:{"id":"71"}', assigned: true })
  assert.deepEqual(sellerDriverText({}, t), { text: 'orders.driverNotAssignedYet', assigned: false })
  assert.deepEqual(sellerDriverText({ deliveryUserId: '  ', deliveryUserName: ' ' }, t), { text: 'orders.driverNotAssignedYet', assigned: false })
})

test('admins: a name sent with the order fills in for a driver missing from the list', () => {
  const known = { name: 'سامر حداد', phone: '0944' }
  assert.deepEqual(resolveAssignedDriver('99', API_DRIVERS, { known }), { name: 'سامر حداد', phone: '0944' })
  assert.deepEqual(resolveAssignedDriver('71', API_DRIVERS, { known: { name: 'غيره' } }), { name: 'سامر', phone: '0944' })
  assert.deepEqual(resolveAssignedDriver(null, API_DRIVERS, { known }), { name: 'سامر حداد', phone: '0944' })
  assert.deepEqual(resolveAssignedDriver('99', API_DRIVERS, { known: { name: null } }), { name: '#99', phone: '—' })
})
