import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchAllSellers } from '../src/utils/sellersList.js'

/** Mirrors GET /admin/users/sellers: `page`/`limit` (default 100, max 200), flat array. */
function fakeBackend(count, { sendTotal = true } = {}) {
  const all = Array.from({ length: count }, (_, i) => ({ id: count - i }))
  const calls = []
  const get = async (params) => {
    calls.push(params)
    const page = Math.max(1, params?.page ?? 1)
    const limit = Math.max(1, Math.min(params?.limit ?? 100, 200))
    const start = (page - 1) * limit
    return {
      data: all.slice(start, start + limit),
      headers: sendTotal ? { 'x-total-count': String(count) } : {},
    }
  }
  return { all, calls, get }
}

for (const sendTotal of [true, false]) {
  for (const count of [0, 1, 99, 100, 101, 200, 250, 437]) {
    test(`returns all ${count} sellers in order (total header: ${sendTotal})`, async () => {
      const { all, get } = fakeBackend(count, { sendTotal })
      assert.deepEqual(await fetchAllSellers(get), all)
    })
  }
}

test('the total header saves requests past the last page', async () => {
  const { calls, get } = fakeBackend(200)
  await fetchAllSellers(get)
  assert.equal(calls.length, 2)
})

test('a seller repeated across pages is listed once', async () => {
  const first = Array.from({ length: 100 }, (_, i) => ({ id: i }))
  const second = [{ id: 99 }, { id: 100 }]
  const rows = await fetchAllSellers(async (p) => ({ data: p?.page === 2 ? second : first }))
  assert.deepEqual(rows.map((r) => r.id), Array.from({ length: 101 }, (_, i) => i))
})

test('a failing page rejects instead of returning a partial list', async () => {
  const { get } = fakeBackend(250)
  await assert.rejects(
    fetchAllSellers((p) => (p?.page === 3 ? Promise.reject(new Error('boom')) : get(p))),
    /boom/,
  )
})
