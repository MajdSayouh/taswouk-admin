import assert from 'node:assert/strict'
import test from 'node:test'
import {
  mapUsageReport,
  readUsageFilters,
  usageReportParams,
  usageTargetLink,
  writeUsageFilters,
} from '../src/utils/usageReport.js'

const read = (qs) => readUsageFilters(new URLSearchParams(qs))

test('the bare page is the screens of the last 30 days', () => {
  assert.deepEqual(read(''), { event: 'screen_view', days: 30, governorate: '', notFoundOnly: false })
  assert.equal(writeUsageFilters(read('')).toString(), '')
  assert.deepEqual(read('event=drop&days=12'), read(''))
})

test('filters round-trip through the URL', () => {
  const filters = read('event=search&days=7&gov=%D8%AD%D9%85%D8%B5&missed=1')
  assert.deepEqual(filters, { event: 'search', days: 7, governorate: 'حمص', notFoundOnly: true })
  assert.deepEqual(read(writeUsageFilters(filters).toString()), filters)
})

test('only a search can find nothing', () => {
  assert.equal(read('event=store_open&missed=1').notFoundOnly, false)
  assert.equal(writeUsageFilters({ ...read('event=store_open'), notFoundOnly: true }).has('missed'), false)
})

test('the request names the backend fields', () => {
  assert.deepEqual(usageReportParams(read('event=search&days=7&missed=1')), {
    event: 'search', days: 7, governorate: '', limit: 50, not_found_only: true,
  })
})

test('maps the response', () => {
  const body = mapUsageReport({
    event: 'banner_click', since: '2026-12-19', total: 5,
    items: [
      { target: '3', name: 'عرض', count: 4, devices: 2, not_found: 0 },
      { target: '9', name: null, count: 1, devices: null, not_found: 0 },
    ],
    daily: [{ day: '2026-12-19', count: 0 }, { day: '2026-12-20', count: 5 }],
  })
  assert.equal(body.top, 4)
  assert.equal(body.items[1].name, null)
  assert.equal(body.items[1].devices, null)
  assert.deepEqual(body.daily[1], { day: '2026-12-20', label: '20/12', count: 5 })
  assert.deepEqual(mapUsageReport(null), { total: 0, items: [], top: 0, daily: [] })
})

test('links a store and a product, unless deleted', () => {
  assert.equal(usageTargetLink('store_open', { target: '7', name: 'x' }), '/stores/7/edit')
  assert.equal(usageTargetLink('product_open', { target: '7', name: 'x' }), '/products/7')
  assert.equal(usageTargetLink('product_open', { target: '7', name: null }), null)
  assert.equal(usageTargetLink('search', { target: 'x', name: 'x' }), null)
})
