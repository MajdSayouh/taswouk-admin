import assert from 'node:assert/strict'
import test from 'node:test'
import {
  parseProductCount,
  productCountsByStoreType,
  sumProductCounts,
} from '../src/utils/storeProductCounts.js'
import { mapStoreFromApi } from '../src/models/Store.js'

test('the store model reads all_products_count, and null when the backend omits it', () => {
  assert.equal(mapStoreFromApi({ id: 1, all_products_count: 12 }).allProductsCount, 12)
  assert.equal(mapStoreFromApi({ id: 1, all_products_count: 0 }).allProductsCount, 0)
  assert.equal(mapStoreFromApi({ id: 1 }).allProductsCount, null)
})

test('a count that is not a number is not shown as one', () => {
  assert.equal(parseProductCount('7'), 7)
  assert.equal(parseProductCount(null), null)
  assert.equal(parseProductCount(''), null)
  assert.equal(parseProductCount('abc'), null)
  assert.equal(parseProductCount(-1), null)
})

test('the sum covers the stores given, and an empty store adds nothing', () => {
  const stores = [{ allProductsCount: 5 }, { allProductsCount: 0 }, { allProductsCount: 3 }]
  assert.equal(sumProductCounts(stores), 8)
})

test('no counts at all is null, not zero: an older backend must not read as empty stores', () => {
  assert.equal(sumProductCounts([{ allProductsCount: null }, {}]), null)
  assert.equal(sumProductCounts([]), null)
})

test('counts are split by store type, an untyped store counting as global', () => {
  const counts = productCountsByStoreType([
    { storeType: 'syrian', allProductsCount: 4 },
    { storeType: 'syrian', allProductsCount: 6 },
    { storeType: 'mall', allProductsCount: 20 },
    { storeType: 'restaurant', allProductsCount: 3 },
    { storeType: null, allProductsCount: 2 },
    { storeType: 'pharmacy', allProductsCount: null },
  ])
  assert.deepEqual(counts, { syrian: 10, global: 2, mall: 20, restaurant: 3, pharmacy: 0 })
})

test('the per-type split is null when no store carries a count', () => {
  assert.equal(productCountsByStoreType([{ storeType: 'syrian' }]), null)
})
