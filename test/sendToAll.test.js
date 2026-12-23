// «إرسال لجميع السائقين» (owner, 2026-12-22): instead of naming a driver, the admin sends the order to
// every driver on shift; the first to accept gets it.
import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { driverOptionsFor, openOffersByOrder, SEND_TO_ALL } from '../src/views/orders/driverOptions.js'

const t = (key) => key
const drivers = [{ value: '7', label: 'سامر' }]

test('sending to all is the first choice for a store order', () => {
  for (const status of ['confirmed', 'preparing']) {
    assert.deepEqual(
      driverOptionsFor({ orderType: 'store', status }, drivers, t).map((o) => o.value),
      [SEND_TO_ALL, '7'],
    )
  }
  assert.deepEqual(driverOptionsFor({ status: 'confirmed' }, drivers, t)[0].label, 'orders.sendToAll.option')
  // No driver id is the word itself.
  assert.ok(!/^\d+$/.test(SEND_TO_ALL))
})

test('a mall order is assigned by name only', () => {
  assert.deepEqual(driverOptionsFor({ orderType: 'mall', status: 'confirmed' }, drivers, t), drivers)
})

test('only a status the backend takes offers it: not before confirming, nor once a driver has it', () => {
  for (const status of ['pending', 'out_for_delivery', 'delivered', 'cancelled', undefined]) {
    assert.deepEqual(driverOptionsFor({ orderType: 'store', status }, drivers, t), drivers, String(status))
  }
})

test('every order of an offered cart shows its offer', () => {
  const byOrder = openOffersByOrder([
    { offer_id: 1, order_ids: [10, 11], sent_to_all: true, seconds_left: 1490, recipients: 4 },
    { offer_id: 2, order_ids: [12], sent_to_all: false, seconds_left: 61, recipients: 2 },
    { offer_id: 3, order_ids: [13], sent_to_all: true, seconds_left: 0, recipients: 2 },
  ])
  assert.deepEqual(byOrder.get('10'), { sentToAll: true, minutesLeft: 25, recipients: 4 })
  assert.equal(byOrder.get('11'), byOrder.get('10'))
  assert.deepEqual(byOrder.get('12'), { sentToAll: false, minutesLeft: 2, recipients: 2 })
  // Over: nothing to wait for.
  assert.equal(byOrder.has('13'), false)
  assert.equal(openOffersByOrder(undefined).size, 0)
})

test('both languages say it', () => {
  for (const lang of ['ar', 'en']) {
    const { orders } = JSON.parse(readFileSync(new URL(`../src/locales/${lang}/pages.json`, import.meta.url), 'utf8'))
    for (const key of ['option', 'sent', 'nobodyOnShift', 'error', 'waiting', 'onOffer']) {
      assert.ok(orders.sendToAll[key], `${lang}: ${key}`)
    }
  }
})
