import assert from 'node:assert/strict'
import test from 'node:test'
import { flattenCategoryTree } from '../src/models/Category.js'
import { categoryIdFromEditorForm } from '../src/utils/productWritePayload.js'
import { categoryIdsChanged, extraCategoryIdsFromApi, productCategoryIds } from '../src/utils/productCategoryIds.js'
import { resolveSavedCategory } from '../src/views/products/productSavedCategory.js'

// A product's saved category read back into its edit form. Trees as GET
// /api/products/categories/tree sends them; without `scope` the backend sends the store and
// restaurant trees only (categoryService.js), so a pharmacy's tree comes with `scope=pharmacy`.
const STORE_TREE = [
  { id: 10, name: 'موضة', is_active: true, children: [
    { id: 11, name: 'حقائب يد', is_active: true, children: [] },
    { id: 13, name: 'ملابس', is_active: true, children: [] },
  ] },
]
const RESTAURANT_TREE = [
  { id: 40, name: 'وجبات', is_active: true, children: [{ id: 41, name: 'برغر', is_active: true, children: [] }] },
]
const PHARMACY_TREE = [
  { id: 30, name: 'عناية شخصية', is_active: true, children: [{ id: 31, name: 'عناية بالشعر', is_active: true, children: [] }] },
  { id: 32, name: 'أدوية', is_active: true, children: [] },
]
const UNSCOPED = flattenCategoryTree([...STORE_TREE, ...RESTAURANT_TREE])
const PHARMACY = flattenCategoryTree(PHARMACY_TREE)

// Like live product 10750: a pharmacy product in «عناية شخصية ‹ عناية بالشعر».
const PHARMACY_PRODUCT = {
  id: 101, store_id: 3, category_id: 31, category_ids: [31],
  category: 'عناية شخصية', sub_category: 'عناية بالشعر',
}
const STORE_PRODUCT = { id: 100, store_id: 1, category_id: 13, category: 'موضة', sub_category: 'ملابس' }

test('a store product resolves against the unscoped tree', () => {
  assert.deepEqual(resolveSavedCategory(STORE_PRODUCT, UNSCOPED), {
    categoryId: '10', category: 'موضة', subCategoryId: '13', subCategory: 'ملابس',
  })
})

test('the cause: a pharmacy product looked up in the unscoped tree alone loses its category ids', () => {
  const form = resolveSavedCategory(PHARMACY_PRODUCT, UNSCOPED)
  // Only the names are left: the pickers, which go by id, show nothing.
  assert.deepEqual(form, {
    categoryId: '', category: 'عناية شخصية', subCategoryId: '', subCategory: 'عناية بالشعر',
  })
  // In its own section's tree it is there.
  assert.deepEqual(resolveSavedCategory(PHARMACY_PRODUCT, PHARMACY), {
    categoryId: '30', category: 'عناية شخصية', subCategoryId: '31', subCategory: 'عناية بالشعر',
  })
})

test('the harm: saving that form tells the server the product has no category left', () => {
  // What buildProductUpdatePayload does with the category (its own module reads import.meta.env).
  const lost = resolveSavedCategory(PHARMACY_PRODUCT, UNSCOPED)
  const primary = categoryIdFromEditorForm(lost)
  assert.equal(primary, null)
  const ids = productCategoryIds(primary, extraCategoryIdsFromApi(PHARMACY_PRODUCT))
  assert.deepEqual(ids, [])
  // A product sent with `category_ids` ([31]) sees a change, so the save sends `category_ids: []`.
  assert.equal(categoryIdsChanged(ids, PHARMACY_PRODUCT.category_ids), true)

  // Resolved in its own tree, nothing about the category is sent.
  const kept = resolveSavedCategory(PHARMACY_PRODUCT, PHARMACY)
  const keptIds = productCategoryIds(categoryIdFromEditorForm(kept), extraCategoryIdsFromApi(PHARMACY_PRODUCT))
  assert.deepEqual(keptIds, [31])
  assert.equal(categoryIdsChanged(keptIds, PHARMACY_PRODUCT.category_ids), false)
})
