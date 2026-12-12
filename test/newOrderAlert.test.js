import assert from 'node:assert/strict'
import test from 'node:test'
import {
  claimRing,
  hasMoreNew,
  isRingEnabled,
  normalizePendingOrders,
  orderLine,
  ordersSince,
  readRungAt,
  setRingEnabled,
  writeRungAt,
} from '../src/utils/newOrderAlert.js'

function memoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  }
}

const payload = {
  count: 3,
  newest_at: '2026-12-12T10:05:00+00:00',
  latest: [
    {
      number: 'C-2238',
      customer_name: 'رقية الحزوري',
      sellers: ['TREND MALL', 'LEMIEL'],
      created_at: '2026-12-12T10:05:00+00:00',
    },
    { number: 'C-2237', customer_name: 'منى الرحال', sellers: [], created_at: '2026-12-12T10:00:00+00:00' },
    { number: 'C-2235', customer_name: '', sellers: ['Shahd'], created_at: '2026-12-12T09:00:00+00:00' },
  ],
}

test('normalizes the endpoint and drops rows it cannot place in time', () => {
  const n = normalizePendingOrders({
    ...payload,
    latest: [...payload.latest, { number: 'C-1', created_at: 'not a date' }, { created_at: payload.newest_at }],
  })
  assert.equal(n.count, 3)
  assert.equal(n.newestAt, Date.parse('2026-12-12T10:05:00+00:00'))
  assert.deepEqual(
    n.latest.map((o) => o.number),
    ['C-2238', 'C-2237', 'C-2235'],
  )
  assert.deepEqual(n.latest[0].sellers, ['TREND MALL', 'LEMIEL'])
})

test('an empty or broken answer is no orders, not an error', () => {
  for (const data of [null, undefined, {}, { count: 'x', latest: 'y' }]) {
    assert.deepEqual(normalizePendingOrders(data), { count: 0, newestAt: null, latest: [] })
  }
})

test('only orders placed after the mark are new, newest first', () => {
  const { latest } = normalizePendingOrders(payload)
  const since = Date.parse('2026-12-12T09:30:00+00:00')
  assert.deepEqual(
    ordersSince(latest, since).map((o) => o.number),
    ['C-2238', 'C-2237'],
  )
  assert.deepEqual(ordersSince(latest, Date.parse(payload.newest_at)), [])
  assert.equal(ordersSince(latest, 0).length, 3)
})

test('says there may be more only when the whole list is new and the count is larger', () => {
  const pending = normalizePendingOrders({ ...payload, count: 7 })
  assert.equal(hasMoreNew(pending.latest, pending), true)
  assert.equal(hasMoreNew(pending.latest.slice(0, 2), pending), false)
  const exact = normalizePendingOrders(payload)
  assert.equal(hasMoreNew(exact.latest, exact), false)
  assert.equal(hasMoreNew([], exact), false)
})

test('one ring per order across tabs: the first tab takes it, the next does not', () => {
  const storage = memoryStorage()
  const at = Date.parse(payload.newest_at)
  assert.equal(readRungAt(storage), null)
  assert.equal(claimRing(at, storage), true)
  assert.equal(claimRing(at, storage), false)
  assert.equal(claimRing(at - 1000, storage), false)
  assert.equal(claimRing(at + 1000, storage), true)
  assert.equal(readRungAt(storage), at + 1000)
})

test('the ring mark survives as a number, zero included', () => {
  const storage = memoryStorage()
  writeRungAt(0, storage)
  assert.equal(readRungAt(storage), 0)
  storage.setItem('taswouk_new_orders_rung_at', 'garbage')
  assert.equal(readRungAt(storage), null)
})

test('ringing is on until this browser turns it off', () => {
  const storage = memoryStorage()
  assert.equal(isRingEnabled(storage), true)
  setRingEnabled(false, storage)
  assert.equal(isRingEnabled(storage), false)
  setRingEnabled(true, storage)
  assert.equal(isRingEnabled(storage), true)
})

test('a toast line names the order, the customer and the stores', () => {
  const { latest } = normalizePendingOrders(payload)
  assert.equal(orderLine(latest[0]), 'C-2238 · رقية الحزوري · TREND MALL، LEMIEL')
  assert.equal(orderLine(latest[1]), 'C-2237 · منى الرحال')
  assert.equal(orderLine(latest[2]), 'C-2235 · Shahd')
})
