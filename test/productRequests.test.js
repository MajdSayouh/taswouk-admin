import assert from 'node:assert/strict'
import test from 'node:test'
import { buildProductRequestParams, mapProductRequestsPage } from '../src/utils/productRequests.js'

test('only a known status and a written search are sent', () => {
  assert.deepEqual(buildProductRequestParams({ status: 'all', search: '  ' }), { page: 1, page_size: 20 })
  assert.deepEqual(buildProductRequestParams({ status: 'new', search: ' قهوة ', page: 2, pageSize: 50 }), {
    page: 2,
    page_size: 50,
    status: 'new',
    search: 'قهوة',
  })
})

test('a customer without a name is shown by phone, and the search is said once', () => {
  const page = mapProductRequestsPage({
    count: 2,
    new_count: 5,
    items: [
      { id: 1, text: 'Nescafe', search_query: 'nescafe', customer: { id: 3, name: '', phone: '0933' } },
      { id: 2, text: 'قهوة 500 غرام', search_query: 'قهوة', customer: { id: 4, name: 'ليلى' } },
    ],
  })
  assert.deepEqual([page.count, page.newCount], [2, 5])
  assert.deepEqual(page.items.map((r) => r.customerName), ['0933', 'ليلى'])
  assert.deepEqual(page.items.map((r) => r.searchQuery), ['', 'قهوة'])
})

test('an empty answer is an empty page', () => {
  assert.deepEqual(mapProductRequestsPage(undefined), { count: 0, newCount: 0, items: [] })
})
