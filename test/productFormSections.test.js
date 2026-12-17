import assert from 'node:assert/strict'
import test from 'node:test'
import {
  LAST_PRODUCT_STORE_KEY,
  categoryPath,
  discountPercent,
  firstErrorField,
  formForNextProduct,
  offerPriceProblem,
  productFormErrors,
  productSectionStatuses,
  readLastProductStore,
  saveBarFloatBox,
  variantRowsChangedBeyondStatus,
  writeLastProductStore,
} from '../src/views/products/productFormSections.js'

const empty = {
  storeId: '', name: '', categoryId: '', category: '', subCategoryId: '', subCategory: '', extraCategoryIds: [],
  sizes: [], colors: [], imageFiles: [], description: '', price: '', isOffer: false, newPrice: '', isActive: true, videoFile: null,
}

test('a new product needs a store and a name (the API requires both); an edit only a name', () => {
  assert.deepEqual(productFormErrors(empty, { mode: 'create' }), {
    storeId: 'products.editor.storeRequired',
    name: 'products.editor.nameRequired',
  })
  assert.deepEqual(productFormErrors({ ...empty, storeId: '3', name: '  ' }, { mode: 'create' }), {
    name: 'products.editor.nameRequired',
  })
  assert.deepEqual(productFormErrors({ ...empty, name: 'حقيبة' }, { mode: 'edit' }), {})
  assert.equal(firstErrorField(productFormErrors(empty, { mode: 'create' })), 'storeId')
  assert.equal(firstErrorField({ name: 'x' }), 'name')
  assert.equal(firstErrorField({}), null)
})

test('the discount shows as a percentage, only for a real discount', () => {
  assert.equal(discountPercent('200', '170'), 15)
  assert.equal(discountPercent(150000, 120000), 20)
  assert.equal(discountPercent('100', '33.4'), 67)
  assert.equal(discountPercent('100', '100'), null)
  assert.equal(discountPercent('100', '120'), null)
  assert.equal(discountPercent('', '50'), null)
  assert.equal(discountPercent('100', ''), null)
})

test('a warning when the offer price is not below the price', () => {
  assert.equal(offerPriceProblem({ isOffer: true, price: '100', newPrice: '100' }), 'notLower')
  assert.equal(offerPriceProblem({ isOffer: true, price: '100', newPrice: '150' }), 'notLower')
  assert.equal(offerPriceProblem({ isOffer: true, price: '100', newPrice: '90' }), null)
  assert.equal(offerPriceProblem({ isOffer: true, price: '100', newPrice: '' }), null)
  assert.equal(offerPriceProblem({ isOffer: false, price: '100', newPrice: '150' }), null)
  assert.equal(offerPriceProblem({ isOffer: true, price: '', newPrice: '150' }), null)
})

test('the category path', () => {
  assert.deepEqual(categoryPath({ category: 'موضة', subCategory: 'حقائب يد' }), ['موضة', 'حقائب يد'])
  assert.deepEqual(categoryPath({ category: 'موضة', subCategory: ' ' }), ['موضة'])
  assert.deepEqual(categoryPath({}), [])
})

test('each section says what it still needs', () => {
  assert.deepEqual(productSectionStatuses({ form: empty, mode: 'create' }), {
    basic: 'missing', category: 'optional', pricing: 'optional', media: 'optional', variants: 'optional',
  })
  const filled = { ...empty, storeId: '1', name: 'حقيبة', categoryId: '4', price: '100', isOffer: true, newPrice: '120' }
  assert.deepEqual(productSectionStatuses({ form: filled, mode: 'create', imageCount: 2, variantCount: 3, variantsIncomplete: true }), {
    basic: 'ok', category: 'ok', pricing: 'warning', media: 'ok', variants: 'missing',
  })
  assert.equal(productSectionStatuses({ form: { ...empty, name: 'x' }, mode: 'edit', variantCount: 2 }).pricing, 'ok')
  assert.equal(productSectionStatuses({ form: { ...empty, videoFile: {} }, mode: 'edit' }).media, 'ok')
})

test('switching a variant on or off is no unsaved change; anything else is', () => {
  const a = { key: 'a', price: '10', status: 'active', imageFiles: [] }
  const b = { key: 'b', price: '20', status: 'active', imageFiles: [] }
  const rows = [a, b]
  assert.equal(variantRowsChangedBeyondStatus(rows, rows), false)
  assert.equal(variantRowsChangedBeyondStatus(rows, [a, { ...b, status: 'inactive' }]), false)
  assert.equal(variantRowsChangedBeyondStatus(rows, [a, { ...b, price: '25' }]), true)
  assert.equal(variantRowsChangedBeyondStatus(rows, [a]), true)
  assert.equal(variantRowsChangedBeyondStatus(rows, [a, { ...b, sku: 'X' }]), true)
  assert.equal(variantRowsChangedBeyondStatus(rows, [a, { ...b, imageFiles: [] }]), true)
})

test('«حفظ وإضافة منتج آخر» keeps the store and the categories, nothing else', () => {
  const form = {
    ...empty, storeId: '2', name: 'حقيبة', description: '<p>x</p>', price: '90', isOffer: true, newPrice: '80',
    categoryId: '4', category: 'موضة', subCategoryId: '9', subCategory: 'حقائب يد', extraCategoryIds: ['12'],
    imageFiles: [{}], sizes: ['M'],
  }
  const next = formForNextProduct(form, empty)
  assert.deepEqual(next, {
    ...empty, storeId: '2', categoryId: '4', category: 'موضة', subCategoryId: '9', subCategory: 'حقائب يد', extraCategoryIds: ['12'],
  })
  assert.notEqual(next.extraCategoryIds, form.extraCategoryIds)
})

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) }
}

test('the last store a product went to is remembered', () => {
  const storage = memoryStorage()
  assert.equal(readLastProductStore(storage), null)
  writeLastProductStore(7, storage)
  assert.equal(readLastProductStore(storage), '7')
  writeLastProductStore('', storage)
  assert.equal(readLastProductStore(storage), '7')
  assert.equal(readLastProductStore(memoryStorage({ [LAST_PRODUCT_STORE_KEY]: '  ' })), null)
  const blocked = { getItem() { throw new Error('denied') }, setItem() { throw new Error('quota') } }
  assert.equal(readLastProductStore(blocked), null)
  assert.doesNotThrow(() => writeLastProductStore(3, blocked))
})

test('the save bar floats only while its place in the form is below the screen', () => {
  const slot = (top) => ({ left: 300.4, width: 820.6, top, bottom: top + 64 })
  // Long form, end not reached: float, as wide as the form.
  assert.deepEqual(saveBarFloatBox(slot(2400), 900), { left: 300, width: 821 })
  // End of the form in view (16 px from the bottom or more): back in its place.
  assert.equal(saveBarFloatBox(slot(900 - 16 - 64), 900), null)
  assert.equal(saveBarFloatBox(slot(200), 900), null)
  // Just short of that: still floating, so it does not jump.
  assert.deepEqual(saveBarFloatBox(slot(900 - 16 - 63), 900), { left: 300, width: 821 })
  // Not laid out, or no window: never floats.
  assert.equal(saveBarFloatBox({ left: 0, width: 0, top: 2400, bottom: 2400 }, 900), null)
  assert.equal(saveBarFloatBox(null, 900), null)
  assert.equal(saveBarFloatBox(slot(2400), 0), null)
})
