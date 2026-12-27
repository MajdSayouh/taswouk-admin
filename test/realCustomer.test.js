import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  NAME_MAX,
  cleanName,
  cleanPhone,
  mapRealCustomer,
  realCustomerBody,
  realCustomerProblem,
} from '../src/utils/realCustomer.js'
import { normalizeOrderDetail } from '../src/utils/orderDetail.js'

const locale = (lang) =>
  JSON.parse(readFileSync(new URL(`../src/locales/${lang}/pages.json`, import.meta.url), 'utf8'))

test('mapRealCustomer reads the server, or null when nothing was written', () => {
  assert.deepEqual(mapRealCustomer({ name: ' سعاد  الأحمد ', phone: '0944000111' }), {
    name: 'سعاد الأحمد',
    phone: '0944000111',
  })
  assert.deepEqual(mapRealCustomer({ name: 'أبو خالد', phone: null }), { name: 'أبو خالد', phone: null })
  assert.equal(mapRealCustomer({ name: '  ', phone: '0944000111' }), null)
  assert.equal(mapRealCustomer(null), null)
  assert.equal(mapRealCustomer('سعاد'), null)
})

test('the phone as the server reads it: Arabic digits, no spaces or dashes', () => {
  assert.equal(cleanPhone('٠٩٤٤ ٠٠٠-١١١'), '0944000111')
  assert.equal(cleanPhone('+963 (944) 000.111'), '+963944000111')
  assert.equal(cleanPhone(undefined), '')
  assert.equal(cleanName('  سعاد\n الأحمد '), 'سعاد الأحمد')
})

test('realCustomerProblem: the name is needed with a phone, digits only', () => {
  assert.equal(realCustomerProblem({ name: 'سعاد', phone: '' }), null)
  assert.equal(realCustomerProblem({ name: 'سعاد', phone: '0944 000 111' }), null)
  assert.equal(realCustomerProblem({ name: '', phone: '' }), null) // takes it off
  assert.equal(realCustomerProblem({ name: ' ', phone: '0944000111' }), 'nameRequired')
  assert.equal(realCustomerProblem({ name: 'سعاد', phone: '09-44' }), 'phoneInvalid')
  assert.equal(realCustomerProblem({ name: 'سعاد', phone: '0944abc111' }), 'phoneInvalid')
  assert.equal(realCustomerProblem({ name: 'س'.repeat(NAME_MAX + 1), phone: '' }), 'nameTooLong')
})

test('realCustomerBody sends both, cleaned', () => {
  assert.deepEqual(realCustomerBody({ name: ' سعاد ', phone: '٠٩٤٤ ٠٠٠ ١١١' }), {
    name: 'سعاد',
    phone: '0944000111',
  })
  assert.deepEqual(realCustomerBody({}), { name: '', phone: '' })
})

test('the order detail carries it for the admin', () => {
  const detail = normalizeOrderDetail({
    id: 7,
    status: 'confirmed',
    items: [],
    real_customer: { name: 'سعاد', phone: null },
    real_customer_editable: true,
  })
  assert.deepEqual(detail.realCustomer, { name: 'سعاد', phone: null })
  assert.equal(detail.realCustomerEditable, true)
  const none = normalizeOrderDetail({ id: 8, status: 'delivered', items: [] })
  assert.equal(none.realCustomer, null)
  assert.equal(none.realCustomerEditable, false)
})

test('every text the row and its window use exists in Arabic and English', () => {
  const keys = [
    'label', 'none', 'add', 'edit', 'title', 'hint', 'name', 'namePlaceholder', 'phone', 'phoneHint',
    'nameRequired', 'nameTooLong', 'phoneInvalid', 'save', 'remove', 'saved', 'removed', 'saveError',
    'driverSees',
  ]
  for (const lang of ['ar', 'en']) {
    const block = locale(lang).orders.realCustomer
    for (const key of keys) assert.ok(block[key], `${lang} orders.realCustomer.${key}`)
  }
})
