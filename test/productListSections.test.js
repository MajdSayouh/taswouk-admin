import assert from 'node:assert/strict'
import test from 'node:test'
import { productsListPath, storeProductPaths } from '../src/constants/services.js'
import { resolveCreateService } from '../src/views/products/productServiceStep.js'
import {
  SECTION_STORE_BUTTONS_MAX,
  activeListService,
  listActiveParam,
  productListTabs,
  productRowService,
  sectionStoreId,
  sectionStorePickerKind,
  storeIdForTab,
} from '../src/views/products/productListSections.js'

// The products list by section (owner, 2026-12-17). Stores as `storesListQuery` gives them:
// `storeType` (none reads `global`) and `allProductsCount` (from `all_products_count`).
const STORES = [
  { id: '1', storeType: 'syrian', allProductsCount: 120 },
  { id: '2', storeType: 'global', allProductsCount: 340 },
  { id: '3', storeType: 'pharmacy', allProductsCount: 45 },
  { id: '4', storeType: 'restaurant', allProductsCount: 38 },
  { id: '6', storeType: 'syrian', allProductsCount: 64 },
  { id: '7', storeType: 'restaurant', allProductsCount: 22 },
  { id: '8', storeType: 'chinese', allProductsCount: 9 },
]

const summary = (tabs) => tabs.map((tab) => [tab.key, tab.productCount])

test('an admin gets «الكل» and the four sections, each with its product count', () => {
  const tabs = productListTabs(STORES, { isSeller: false })
  assert.deepEqual(summary(tabs), [
    ['all', 638],
    ['syrian', 184],
    // No market store yet: its tab stays, with 0.
    ['mall', 0],
    ['restaurant', 60],
    ['pharmacy', 45],
  ])
  assert.equal(tabs[0].service, null)
  assert.equal(tabs[3].service.key, 'restaurant')
})

test('no counts from the backend: tabs without numbers, never a wrong 0', () => {
  const bare = STORES.map(({ id, storeType }) => ({ id, storeType }))
  assert.deepEqual(
    summary(productListTabs(bare, { isSeller: false })).map(([, count]) => count),
    [null, null, null, null, null],
  )
})

test('a seller gets tabs only for stores in two sections or more, and only those sections', () => {
  const seller = (ids) =>
    summary(productListTabs(STORES.filter((s) => ids.includes(s.id)), { isSeller: true }))
  assert.deepEqual(seller(['1']), [])
  assert.deepEqual(seller(['1', '6']), [])
  assert.deepEqual(seller(['1', '4']), [
    ['all', 158],
    ['syrian', 120],
    ['restaurant', 38],
  ])
})

test('the tab in the link: one of the tabs, else «الكل»', () => {
  const admin = productListTabs(STORES, { isSeller: false })
  assert.equal(activeListService('restaurant', admin), 'restaurant')
  assert.equal(activeListService('mall', admin), 'mall')
  for (const key of [null, '', 'all', 'global', 'chinese', 'nope']) {
    assert.equal(activeListService(key, admin), null, String(key))
  }
  const seller = productListTabs([STORES[0], STORES[3]], { isSeller: true })
  assert.equal(activeListService('pharmacy', seller), null)
  assert.equal(activeListService('restaurant', []), null)
})

test('a section tab lists the store in the link, its only store, or asks for one', () => {
  const pick = (service, requestedStoreId) => sectionStoreId({ service, requestedStoreId, stores: STORES })
  assert.equal(pick('restaurant', '7'), '7')
  assert.equal(pick('restaurant', null), null)
  // A store of another section is not this tab's.
  assert.equal(pick('restaurant', '3'), null)
  assert.equal(pick('pharmacy', null), '3')
  assert.equal(pick('pharmacy', '4'), '3')
  assert.equal(pick('mall', null), null)
})

test('moving to another tab keeps the store only when it is in that section', () => {
  const keep = (nextService, storeId) => storeIdForTab({ nextService, storeId, stores: STORES })
  assert.equal(keep('restaurant', '4'), '4')
  assert.equal(keep('pharmacy', '4'), null)
  assert.equal(keep(null, '4'), null)
  assert.equal(keep('restaurant', null), null)
  assert.equal(keep('restaurant', '99'), null)
})

test('buttons up to eight stores, a Select with search past that', () => {
  assert.equal(SECTION_STORE_BUTTONS_MAX, 8)
  assert.equal(sectionStorePickerKind(1), 'buttons')
  assert.equal(sectionStorePickerKind(8), 'buttons')
  assert.equal(sectionStorePickerKind(9), 'select')
})

test("a product row's section comes from its store", () => {
  const byId = new Map(STORES.map((s) => [s.id, s]))
  assert.equal(productRowService('4', byId).key, 'restaurant')
  assert.equal(productRowService(3, byId).key, 'pharmacy')
  assert.equal(productRowService('2', byId).key, 'global')
  assert.equal(productRowService('8', byId).key, 'global')
  assert.equal(productRowService('99', byId), null)
  assert.equal(productRowService('', byId), null)
})

test('list links: a section tab and its store; any other key opens «الكل»', () => {
  assert.equal(productsListPath(), '/products')
  assert.equal(productsListPath({ service: 'restaurant' }), '/products?service=restaurant')
  assert.equal(productsListPath({ service: 'restaurant', storeId: 7 }), '/products?service=restaurant&store_id=7')
  assert.equal(productsListPath({ service: 'global' }), '/products')
})

test('the add page opens the step for a section with no store to add to', () => {
  const noMarket = STORES
  assert.equal(
    resolveCreateService({ requestedService: 'mall', requestedStoreId: null, stores: noMarket, isSeller: false }).service,
    null,
  )
  assert.equal(
    resolveCreateService({ requestedService: 'restaurant', requestedStoreId: null, stores: noMarket, isSeller: false })
      .service,
    'restaurant',
  )
  assert.equal(
    resolveCreateService({ requestedService: 'global', requestedStoreId: null, stores: [STORES[0]], isSeller: false })
      .service,
    null,
  )
})

test("a store's page opens its products on its section's tab, and the add page locked on it", () => {
  assert.deepEqual(storeProductPaths({ storeType: 'restaurant', storeId: 4 }), {
    list: '/products?service=restaurant&store_id=4',
    create: '/products/create?service=restaurant&storeId=4',
  })
  // A market store (after mall_cutover) is a store like the others.
  assert.deepEqual(storeProductPaths({ storeType: 'mall', storeId: '5' }), {
    list: '/products?service=mall&store_id=5',
    create: '/products/create?service=mall&storeId=5',
  })
  // Outside the four (global, no type, unknown): «الكل» on the store; the add page, locked on it,
  // takes the store's own section from the stores list.
  for (const storeType of ['global', null, 'chinese']) {
    assert.deepEqual(storeProductPaths({ storeType, storeId: 9 }), {
      list: '/products?store_id=9',
      create: '/products/create?service=global&storeId=9',
    }, String(storeType))
  }
})

test('the status filter is the server\'s; the column\'s counts only while the toolbar shows all', () => {
  assert.equal(listActiveParam('all', null), null)
  assert.equal(listActiveParam('active', null), true)
  assert.equal(listActiveParam('inactive', ['active']), false)
  assert.equal(listActiveParam('all', ['inactive']), false)
  assert.equal(listActiveParam('all', ['active', 'inactive']), null)
})
