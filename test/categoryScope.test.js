import assert from 'node:assert/strict'
import test from 'node:test'
import { CATEGORY_SCOPES } from '../src/models/Category.js'
import { mapStoreFromApi } from '../src/models/Store.js'
import { categoryScopeForStoreId, categoryScopeForStoreType } from '../src/utils/categoryPicker.js'

test('each store type files its products under the backend section', () => {
  assert.equal(categoryScopeForStoreType('pharmacy'), 'pharmacy')
  assert.equal(categoryScopeForStoreType('restaurant'), 'restaurant')
  assert.equal(categoryScopeForStoreType('mall'), 'mall')
  assert.equal(categoryScopeForStoreType('syrian'), 'store')
  assert.equal(categoryScopeForStoreType('global'), 'store')
  assert.equal(categoryScopeForStoreType(null), undefined)
})

test('the pharmacy section is selectable in the categories page', () => {
  assert.ok(CATEGORY_SCOPES.includes('pharmacy'))
})

// The product pages read the shared stores list (`storesListQuery`), which holds
// `mapStoreFromApi` models. They used to read `store_type` from it, found nothing, and
// offered a pharmacy every section's categories (store 289, 2026-12-17).
const sharedStores = [
  { id: 289, name: 'صيدلية العناية الطبية', store_type: 'pharmacy' },
  { id: 286, name: 'اجبان والبان هريرة', store_type: 'mall' },
  { id: 12, name: 'مطعم', store_type: 'restaurant' },
  { id: 195, name: 'SadekLab', store_type: 'syrian' },
].map(mapStoreFromApi)

test('the picked store in the shared list gives its section', () => {
  assert.equal(categoryScopeForStoreId(sharedStores, '289'), 'pharmacy')
  assert.equal(categoryScopeForStoreId(sharedStores, 289), 'pharmacy')
  assert.equal(categoryScopeForStoreId(sharedStores, '286'), 'mall')
  assert.equal(categoryScopeForStoreId(sharedStores, '12'), 'restaurant')
  assert.equal(categoryScopeForStoreId(sharedStores, '195'), 'store')
})

test('no store picked, or one the list lacks, gives no section', () => {
  assert.equal(categoryScopeForStoreId(sharedStores, ''), undefined)
  assert.equal(categoryScopeForStoreId(sharedStores, null), undefined)
  assert.equal(categoryScopeForStoreId(sharedStores, '999'), undefined)
  assert.equal(categoryScopeForStoreId(undefined, '289'), undefined)
})
