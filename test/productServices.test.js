import assert from 'node:assert/strict'
import test from 'node:test'
import {
  OTHER_STORES_SERVICE,
  PRODUCT_SERVICES,
  countStoresByService,
  productCreatePath,
  productServiceByKey,
  serviceForStoreType,
  storeServiceKey,
  storesForService,
} from '../src/constants/services.js'
import { categoryScopeForStoreType } from '../src/utils/categoryPicker.js'
import {
  LAST_PRODUCT_STORE_KEY,
  lastServiceStoreKey,
  readLastServiceStore,
  writeLastServiceStore,
} from '../src/views/products/productFormSections.js'
import {
  formWithoutSection,
  initialStoreForService,
  resolveCreateService,
  serviceCards,
} from '../src/views/products/productServiceStep.js'

// «اختار القسم أول» (owner, 2026-12-17). Stores as `storesListQuery` gives them (mapStoreFromApi):
// the type field is `storeType`, and a store sent without one reads `global`.
const STORES = [
  { id: '1', name: 'الياسمين', storeType: 'syrian' },
  { id: '2', name: 'بيت الأزياء', storeType: 'global' },
  { id: '3', name: 'الشفاء', storeType: 'pharmacy' },
  { id: '4', name: 'الشام', storeType: 'restaurant' },
  { id: '5', name: 'النور', storeType: 'mall' },
  { id: '6', name: 'الورد', storeType: 'syrian' },
  { id: '7', name: 'البيت', storeType: 'restaurant' },
  { id: '8', name: 'الصين', storeType: 'chinese' },
]

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) }
}

test('each store type maps to its section; global, none and unknown types to none', () => {
  assert.equal(serviceForStoreType('syrian'), 'syrian')
  assert.equal(serviceForStoreType('mall'), 'mall')
  assert.equal(serviceForStoreType('restaurant'), 'restaurant')
  assert.equal(serviceForStoreType('pharmacy'), 'pharmacy')
  for (const type of ['global', null, undefined, '', 'chinese']) {
    assert.equal(serviceForStoreType(type), null, String(type))
    assert.equal(storeServiceKey(type), 'global', String(type))
  }
  assert.deepEqual(
    PRODUCT_SERVICES.map((s) => s.key),
    ['syrian', 'mall', 'restaurant', 'pharmacy'],
  )
})

test("a section's categories are the tree its store type already maps to", () => {
  for (const service of [...PRODUCT_SERVICES, OTHER_STORES_SERVICE]) {
    assert.equal(categoryScopeForStoreType(service.storeType), service.categoryScope, service.key)
  }
})

test('only a known ?service= value is read', () => {
  assert.equal(productServiceByKey('restaurant')?.key, 'restaurant')
  assert.equal(productServiceByKey(' pharmacy ')?.key, 'pharmacy')
  assert.equal(productServiceByKey('global'), OTHER_STORES_SERVICE)
  assert.equal(productServiceByKey('store'), null)
  assert.equal(productServiceByKey(null), null)
})

test('stores are filtered by section; the stores outside the four are listed together', () => {
  assert.deepEqual(storesForService(STORES, 'restaurant').map((s) => s.id), ['4', '7'])
  assert.deepEqual(storesForService(STORES, 'syrian').map((s) => s.id), ['1', '6'])
  assert.deepEqual(storesForService(STORES, 'global').map((s) => s.id), ['2', '8'])
  assert.deepEqual(storesForService(STORES, 'mall').map((s) => s.id), ['5'])
  assert.deepEqual(storesForService(null, 'mall'), [])
  assert.deepEqual(countStoresByService(STORES), { syrian: 2, mall: 1, restaurant: 2, pharmacy: 1, global: 2 })
})

test('the step: four cards for an admin, an empty section disabled; a seller sees only theirs', () => {
  const noMall = STORES.filter((s) => s.storeType !== 'mall')
  const admin = serviceCards(noMall, { isSeller: false })
  assert.deepEqual(
    admin.cards.map((c) => [c.service.key, c.storeCount]),
    [['syrian', 2], ['mall', 0], ['restaurant', 2], ['pharmacy', 1]],
  )
  assert.equal(admin.otherCount, 2)
  const seller = serviceCards([STORES[0], STORES[3]], { isSeller: true })
  assert.deepEqual(seller.cards.map((c) => c.service.key), ['syrian', 'restaurant'])
  assert.equal(seller.otherCount, 0)
})

test('the section the page is on', () => {
  const admin = (requestedService, requestedStoreId = null) =>
    resolveCreateService({ requestedService, requestedStoreId, stores: STORES, isSeller: false })
  assert.deepEqual(admin(null), { service: null, lockedStoreId: null, canChange: false })
  assert.deepEqual(admin('restaurant'), { service: 'restaurant', lockedStoreId: null, canChange: true })
  assert.deepEqual(admin('nope'), { service: null, lockedStoreId: null, canChange: false })
  // A store's own page links with its id: that store, locked, in its own section.
  assert.deepEqual(admin('restaurant', '3'), { service: 'pharmacy', lockedStoreId: '3', canChange: false })
  // A store the list does not hold (yet) locks nothing.
  assert.deepEqual(admin('restaurant', '99'), { service: 'restaurant', lockedStoreId: null, canChange: true })

  const seller = (stores, requestedService = null) =>
    resolveCreateService({ requestedService, requestedStoreId: null, stores, isSeller: true })
  // One store, or every store in one section: no step, no «تغيير القسم».
  assert.deepEqual(seller([STORES[2]]), { service: 'pharmacy', lockedStoreId: null, canChange: false })
  assert.deepEqual(seller([STORES[0], STORES[5]]), { service: 'syrian', lockedStoreId: null, canChange: false })
  // Two sections: the step, and only a section the seller has.
  assert.equal(seller([STORES[0], STORES[3]]).service, null)
  assert.equal(seller([STORES[0], STORES[3]], 'restaurant').service, 'restaurant')
  assert.equal(seller([STORES[0], STORES[3]], 'pharmacy').service, null)
})

test('each section remembers its own last store', () => {
  const storage = memoryStorage()
  assert.equal(lastServiceStoreKey('restaurant'), `${LAST_PRODUCT_STORE_KEY}.restaurant`)
  writeLastServiceStore('restaurant', 7, storage)
  writeLastServiceStore('syrian', '6', storage)
  writeLastServiceStore('pharmacy', '', storage)
  assert.equal(readLastServiceStore('restaurant', storage), '7')
  assert.equal(readLastServiceStore('syrian', storage), '6')
  assert.equal(readLastServiceStore('pharmacy', storage), null)
  const blocked = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } }
  assert.equal(readLastServiceStore('restaurant', blocked), null)
  assert.doesNotThrow(() => writeLastServiceStore('restaurant', 4, blocked))
})

test("the store a section's form starts on", () => {
  const start = (service, initial = {}, lockedStoreId = null) =>
    initialStoreForService({ service, stores: STORES, lockedStoreId, storage: memoryStorage(initial) })
  assert.equal(start('restaurant'), null)
  assert.equal(start('restaurant', { [lastServiceStoreKey('restaurant')]: '7' }), '7')
  // The section's only store.
  assert.equal(start('mall'), '5')
  // A remembered store that is not (or no longer) in this section is not picked.
  assert.equal(start('restaurant', { [lastServiceStoreKey('restaurant')]: '3' }), null)
  // From before sections: the one store every product remembered, if it is in this section.
  assert.equal(start('restaurant', { [LAST_PRODUCT_STORE_KEY]: '4' }), '4')
  assert.equal(start('syrian', { [LAST_PRODUCT_STORE_KEY]: '4' }), null)
  assert.equal(start('restaurant', { [LAST_PRODUCT_STORE_KEY]: '4', [lastServiceStoreKey('restaurant')]: '7' }), '7')
  assert.equal(start('restaurant', {}, '4'), '4')
})

test('leaving a section empties the store and categories, and keeps the rest', () => {
  const form = {
    storeId: '4', name: 'شاورما', price: '25000', description: '<p>وصف</p>', imageFiles: ['a.jpg'],
    categoryId: '40', category: 'وجبات', subCategoryId: '41', subCategory: 'برغر', extraCategoryIds: ['42'],
  }
  assert.deepEqual(formWithoutSection(form), {
    storeId: '', name: 'شاورما', price: '25000', description: '<p>وصف</p>', imageFiles: ['a.jpg'],
    categoryId: '', category: '', subCategoryId: '', subCategory: '', extraCategoryIds: [],
  })
})

test('the add-product link', () => {
  assert.equal(productCreatePath(), '/products/create')
  assert.equal(productCreatePath({ service: 'restaurant' }), '/products/create?service=restaurant')
  assert.equal(productCreatePath({ service: 'pharmacy', storeId: 3 }), '/products/create?service=pharmacy&storeId=3')
})
