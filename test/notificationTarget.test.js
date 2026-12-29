import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  categoryTargetOptions,
  isHttpsUrl,
  notificationTargets,
  withNotificationTarget,
} from '../src/utils/notificationTarget.js'

test('no target leaves the data as it was', () => {
  assert.equal(withNotificationTarget({ target: 'none' }, undefined), undefined)
  assert.deepEqual(withNotificationTarget({}, { url: '/orders' }), { url: '/orders' })
})

test('a picked record goes out with its number as text', () => {
  const picked = { target: 'product', targetRecord: { value: 63246, label: 'مقلاة' } }
  assert.deepEqual(withNotificationTarget(picked), { target: 'product', id: '63246' })
  assert.deepEqual(withNotificationTarget({ target: 'order', targetOrderId: 7 }), { target: 'order', id: '7' })
})

test('a screen carries nothing else, whatever another choice left in the form', () => {
  const values = { target: 'offers', targetRecord: { value: 5 }, targetUrl: 'https://x.com' }
  assert.deepEqual(withNotificationTarget(values), { target: 'offers' })
})

test('a link carries its address, and a title only when written', () => {
  const link = { target: 'link', targetUrl: ' https://taswouk.com ', targetName: ' ' }
  assert.deepEqual(withNotificationTarget(link), { target: 'link', url: 'https://taswouk.com' })
  assert.equal(withNotificationTarget({ ...link, targetName: 'تسوق' }).name, 'تسوق')
})

test('the target wins over the extra JSON and keeps the rest of it', () => {
  assert.deepEqual(withNotificationTarget({ target: 'wallet' }, { target: 'x', a: '1' }), { target: 'wallet', a: '1' })
})

test('only https links pass', () => {
  assert.ok(isHttpsUrl('https://taswouk.com/ar'))
  for (const bad of ['', null, 'http://a.com', 'https://', 'https://a b.com', 'javascript:alert(1)']) {
    assert.equal(isHttpsUrl(bad), false, String(bad))
  }
})

test('a broadcast does not offer an order', () => {
  assert.equal(notificationTargets().includes('order'), false)
  assert.ok(notificationTargets({ withOrder: true }).includes('order'))
  assert.equal(notificationTargets()[0], 'none')
})

test('every target has a name in both languages', () => {
  for (const language of ['ar', 'en']) {
    const file = new URL(`../src/locales/${language}/pages.json`, import.meta.url)
    const { options } = JSON.parse(readFileSync(file, 'utf8')).notifications.target
    for (const target of notificationTargets({ withOrder: true })) assert.ok(options[target], `${language} ${target}`)
  }
})

test('categories are listed under their section and parents', () => {
  const tree = [{ id: 1, name: 'المطبخ', scope: 'store', sub_categories: [{ id: 2, name: 'مقالي', scope: 'store' }] }]
  assert.deepEqual(categoryTargetOptions(tree, () => 'المتاجر'), [
    { value: '1', label: 'المتاجر › المطبخ' },
    { value: '2', label: 'المتاجر › المطبخ › مقالي' },
  ])
})
