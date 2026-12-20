import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildBulkFeeExemptPayload,
  feeExemptField,
  feeExemptReason,
  normalizeBulkFeeExemptResult,
} from '../src/utils/feeExempt.js'
import { sanitizeProductWritePayload } from '../src/utils/productWritePayload.js'
import { buildStoreOfferPayload } from '../src/utils/storePricing.js'
import { mapCategoryTree } from '../src/models/CategoryTree.js'
import ar from '../src/locales/ar/pages.json' with { type: 'json' }
import en from '../src/locales/en/pages.json' with { type: 'json' }

test('the reason is one the screens can name, or none', () => {
  assert.equal(feeExemptReason({ fee_exempt_reason: 'category' }), 'category')
  assert.equal(feeExemptReason({ fee_exempt_reason: null }), null)
  assert.equal(feeExemptReason({ fee_exempt_reason: 'else' }), null)
  assert.equal(feeExemptReason(null), null)
})

test('the group request carries each id once, as a number', () => {
  assert.deepEqual(buildBulkFeeExemptPayload({ productIds: ['3', 3, 7], feeExempt: true }), {
    product_ids: [3, 7],
    fee_exempt: true,
  })
  assert.deepEqual(normalizeBulkFeeExemptResult({ updated: ['3'], unchanged: 1 }), { updated: [3], unchanged: 1 })
  assert.deepEqual(normalizeBulkFeeExemptResult(null), { updated: [], unchanged: 0 })
})

test('a new product sends the exemption only when it is on', () => {
  assert.equal(feeExemptField({ feeExempt: true }, { creating: true }), true)
  assert.equal(feeExemptField({ feeExempt: false }, { creating: true }), null)
})

test('an edit sends it on or off, and never for a viewer who was not told', () => {
  assert.equal(feeExemptField({ feeExempt: true }), true)
  assert.equal(feeExemptField({ feeExempt: false }), false)
  assert.equal(feeExemptField({ feeExempt: null }), null)
  assert.equal(feeExemptField({}), null)
})

test('the write payload lets the key through, not the form field', () => {
  assert.deepEqual(sanitizeProductWritePayload({ name: 'x', fee_exempt: false, feeExempt: true }), {
    name: 'x',
    fee_exempt: false,
  })
})

test("the store's exemption goes with the offer, from the admin alone", () => {
  const offer = { action: 'apply', discountType: 'percent', value: 10 }
  assert.deepEqual(buildStoreOfferPayload({ ...offer, feeExempt: true }), {
    action: 'apply', discount_type: 'percent', value: 10, fee_exempt: true,
  })
  assert.equal(buildStoreOfferPayload({ ...offer, feeExempt: false }).fee_exempt, false)
  assert.equal('fee_exempt' in buildStoreOfferPayload(offer), false)
  assert.deepEqual(buildStoreOfferPayload({ action: 'remove', feeExempt: true }), { action: 'remove' })
})

test('a category under an exempt one reads as exempt with it', () => {
  const [root, plain] = mapCategoryTree([
    { id: 1, name: 'أ', fee_exempt: true, sub_categories: [
      { id: 2, name: 'ب', fee_exempt: false, sub_categories: [{ id: 3, name: 'ج' }] },
    ] },
    { id: 4, name: 'د', fee_exempt: null },
  ])
  const child = root.children[0]
  assert.deepEqual([root.feeExempt, root.feeExemptInherited], [true, false])
  assert.deepEqual([child.feeExempt, child.feeExemptInherited], [false, true])
  assert.equal(child.children[0].feeExemptInherited, true)
  assert.deepEqual([plain.feeExempt, plain.feeExemptInherited], [false, false])
})

test('both languages hold the same wording keys', () => {
  const keys = (node, path = '') =>
    Object.entries(node).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${path}${k}.`) : [`${path}${k}`]))
  assert.deepEqual(keys(ar.feeExempt).sort(), keys(en.feeExempt).sort())
})
