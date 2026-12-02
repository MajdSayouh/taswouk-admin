import assert from 'node:assert/strict'
import test from 'node:test'
import {
  activeCustomersParams,
  hasNarrowingFilters,
  mapActiveCustomers,
  readActiveFilters,
  writeActiveFilters,
} from '../src/utils/activeCustomers.js'

const read = (qs) => readActiveFilters(new URLSearchParams(qs))

test('the bare page is the last 30 days, newest buyer first', () => {
  assert.deepEqual(read(''), {
    days: 30,
    deliveredOnly: false,
    search: '',
    governorate: '',
    minOrders: 1,
    sort: 'last_order',
    page: 1,
  })
  assert.equal(writeActiveFilters(read('')).toString(), '')
})

test('filters round-trip through the URL', () => {
  const qs = 'days=90&delivered=1&q=%D9%84%D9%8A%D9%84%D9%89&gov=%D8%AD%D9%85%D8%B5&min=3&sort=amount&page=2'
  const filters = read(qs)
  assert.deepEqual(filters, {
    days: 90,
    deliveredOnly: true,
    search: 'ليلى',
    governorate: 'حمص',
    minOrders: 3,
    sort: 'amount',
    page: 2,
  })
  assert.deepEqual(read(writeActiveFilters(filters).toString()), filters)
})

test('a value out of range falls back to its default', () => {
  const filters = read('days=0&min=-2&sort=drop&page=1.5&delivered=yes')
  assert.equal(filters.days, 30)
  assert.equal(filters.minOrders, 1)
  assert.equal(filters.sort, 'last_order')
  assert.equal(filters.page, 1)
  assert.equal(filters.deliveredOnly, false)
  assert.equal(read('days=366').days, 30)
})

test('only the narrowing filters offer to be cleared', () => {
  assert.equal(hasNarrowingFilters(read('days=7&sort=orders&page=3')), false)
  for (const qs of ['delivered=1', 'q=x', 'gov=x', 'min=2']) assert.equal(hasNarrowingFilters(read(qs)), true)
  assert.equal(hasNarrowingFilters(read('q=%20%20')), false)
})

test('the request names the backend fields', () => {
  assert.deepEqual(activeCustomersParams(read('days=7&q=%20sam%20&min=2&delivered=1')), {
    days: 7,
    delivered_only: true,
    search: 'sam',
    governorate: '',
    min_orders: 2,
    sort: 'last_order',
    page: 1,
    page_size: 20,
  })
})

test('maps the response', () => {
  const body = mapActiveCustomers({
    days: 30,
    since: '2026-11-02T10:00:00Z',
    total: 1,
    active_count: 4,
    orders_count: 3,
    amount: 150.5,
    governorates: ['حمص'],
    page: 1,
    page_size: 20,
    items: [
      {
        id: 7,
        name: ' ليلى ',
        phone: '0912',
        email: '',
        governorate: 'حمص',
        role: 'CUSTOMER',
        is_active: true,
        is_deleted: false,
        joined_at: '2026-01-01T00:00:00Z',
        orders_count: 3,
        delivered_count: 2,
        amount: 150.5,
        first_order_at: '2026-11-03T00:00:00Z',
        last_order_at: '2026-12-01T00:00:00Z',
      },
    ],
  })
  assert.equal(body.activeCount, 4)
  assert.deepEqual(body.governorates, ['حمص'])
  assert.equal(body.items[0].name, 'ليلى')
  assert.equal(body.items[0].deliveredCount, 2)
  assert.equal(body.items[0].lastOrderAt, '2026-12-01T00:00:00Z')
  assert.deepEqual(mapActiveCustomers(null).items, [])
})
