import assert from 'node:assert/strict'
import test from 'node:test'
import { notificationTarget, openNotificationUrl } from '../src/utils/notificationLink.js'

test('a page link stays inside the dashboard, with or without its base', () => {
  assert.deepEqual(notificationTarget('/orders?status=pending'), { path: '/orders?status=pending' })
  assert.deepEqual(notificationTarget('/dashboard/orders'), { path: '/orders' })
  assert.deepEqual(notificationTarget('orders'), { path: '/orders' })
  assert.deepEqual(notificationTarget('/dashboard'), { path: '/' })
  assert.deepEqual(notificationTarget('/dashboards'), { path: '/dashboards' })
})

test('another site opens as it is; anything else opens nothing', () => {
  assert.deepEqual(notificationTarget('https://example.com/x'), { href: 'https://example.com/x' })
  for (const url of ['', null, undefined, 'javascript:alert(1)', 'taswouk://order/1']) {
    assert.equal(notificationTarget(url), null, String(url))
  }
})

test('opening goes through the router, which knows the base', () => {
  const paths = []
  openNotificationUrl('/moderation', (path) => paths.push(path))
  openNotificationUrl('', (path) => paths.push(path))
  assert.deepEqual(paths, ['/moderation'])
})
