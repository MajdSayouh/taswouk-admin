import assert from 'node:assert/strict'
import test from 'node:test'
import { customerNotes, DELIVERY_INSTRUCTIONS } from '../src/utils/customerNotes.js'
import { normalizeOrderDetail } from '../src/utils/orderDetail.js'

const notesOf = (raw) => customerNotes(normalizeOrderDetail(raw))

test("the order's note and missing-item choice reach the dashboard", () => {
  const detail = normalizeOrderDetail({
    id: 7,
    note: '  الباب الخلفي، لا ترنّ الجرس  ',
    delivery_instruction: 'contact_me',
    items: [],
  })
  assert.equal(detail.note, 'الباب الخلفي، لا ترنّ الجرس')
  assert.equal(detail.deliveryInstruction, 'contact_me')
  assert.deepEqual(customerNotes(detail), {
    note: 'الباب الخلفي، لا ترنّ الجرس',
    deliveryInstruction: 'contact_me',
    items: [],
    any: true,
  })
})

test('item notes are listed with their product, items without one are left out', () => {
  const notes = notesOf({
    id: 8,
    items: [
      { id: 1, order_id: 8, product_id: 10, product_name: 'برغر', note: ' بدون كتشب ' },
      { id: 2, order_id: 8, product_id: 11, product_name: 'بطاطا', note: null },
      { id: 3, order_id: 8, product_id: 12, product_name: 'كولا', note: '   ' },
    ],
  })
  assert.equal(notes.any, true)
  assert.equal(notes.note, '')
  assert.deepEqual(notes.items, [{ key: '10:0', productName: 'برغر', note: 'بدون كتشب' }])
})

test('each line carries its own note for the items table', () => {
  const detail = normalizeOrderDetail({
    id: 9,
    items: [{ id: 1, product_id: 10, product_name: 'برغر', note: 'مع مخلل' }, { id: 2, product_id: 11 }],
  })
  assert.deepEqual(
    detail.items.map((item) => item.note),
    ['مع مخلل', ''],
  )
})

test('an order with nothing said shows none', () => {
  assert.deepEqual(notesOf({ id: 10, note: null, delivery_instruction: '', items: [{ product_id: 1 }] }), {
    note: '',
    deliveryInstruction: '',
    items: [],
    any: false,
  })
  assert.equal(customerNotes(null).any, false)
})

test('a split cart shows the note it carries once, from the cart itself', () => {
  const notes = notesOf({
    id: 11,
    note: 'اتصلوا قبل الوصول',
    delivery_instruction: 'replace_with_similar',
    stores: [
      { order_id: 11, store_name: 'أ', status: 'pending' },
      { order_id: 12, store_name: 'ب', status: 'pending' },
    ],
    items: [{ id: 5, order_id: 12, product_id: 3, product_name: 'شاورما', note: 'حار' }],
  })
  assert.equal(notes.note, 'اتصلوا قبل الوصول')
  assert.equal(notes.deliveryInstruction, 'replace_with_similar')
  assert.deepEqual(notes.items.map((item) => item.note), ['حار'])
})

test("a missing-item code the dashboard does not know is kept, so it is still shown", () => {
  const notes = notesOf({ id: 12, delivery_instruction: 'leave_at_door' })
  assert.equal(notes.deliveryInstruction, 'leave_at_door')
  assert.equal(DELIVERY_INSTRUCTIONS.includes(notes.deliveryInstruction), false)
  assert.equal(notes.any, true)
})

test('every known code has an Arabic and an English label', async () => {
  const { readFile } = await import('node:fs/promises')
  for (const lang of ['ar', 'en']) {
    const pages = JSON.parse(await readFile(new URL(`../src/locales/${lang}/pages.json`, import.meta.url), 'utf8'))
    const labels = pages.orders.customerNote.instruction
    for (const code of DELIVERY_INSTRUCTIONS) {
      assert.ok(labels[code], `${lang}: ${code}`)
    }
  }
})
