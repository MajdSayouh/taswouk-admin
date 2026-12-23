import assert from 'node:assert/strict'
import test from 'node:test'
import { USER_ROLES, buyerKey, roleCountRows, userListParams } from '../src/utils/userDirectory.js'

/** GET /api/accounts/admin/users: reads `page` and `limit` (100 when it is missing), ignores the rest. */
const serve = (all, { page = 1, limit = 100 }) => all.slice((page - 1) * limit, page * limit)

test('paging through a list shows every account once', () => {
  const all = Array.from({ length: 250 }, (_, i) => i + 1)
  const seen = []
  for (let page = 1; page <= 13; page += 1) seen.push(...serve(all, userListParams({ page, pageSize: 20 })))
  assert.deepEqual(seen, all)
})

test('the search goes to the server; what is not given is not sent', () => {
  assert.deepEqual(userListParams({ page: 2, pageSize: 50, search: ' ليلى ' }), { page: 2, limit: 50, search: 'ليلى' })
  assert.deepEqual(userListParams(), {})
})

test('the home chart counts each role by its own total', () => {
  assert.deepEqual(
    roleCountRows([
      { role: 'ADMIN', count: 3 },
      { role: 'CUSTOMER', count: 4210 },
      { role: 'MOLL', count: 0 },
      { role: 'SELLER', count: undefined },
    ]),
    [
      { key: 'admin', count: 3 },
      { key: 'customer', count: 4210 },
    ],
  )
  assert.equal(new Set(USER_ROLES).size, USER_ROLES.length)
})

test('buyers are counted by account, then phone; a shared name is not one buyer', () => {
  const buyers = (orders) => new Set(orders.map(buyerKey)).size
  assert.equal(
    buyers([
      { id: 1, customerId: 7, customerName: 'أحمد' },
      { id: 2, customerId: 8, customerName: 'أحمد' },
      { id: 3, customerId: 7, customerName: 'أحمد محمد' },
    ]),
    2,
  )
  assert.equal(buyers([{ id: 1, customerPhone: '0999' }, { id: 2, customerPhone: '0999' }]), 1)
  // Nothing known about them: each order is its own buyer.
  assert.equal(buyers([{ id: 1, customerName: '—' }, { id: 2 }]), 2)
})
