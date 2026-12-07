import assert from 'node:assert/strict'
import test from 'node:test'
import { mergeFixReport } from '../src/utils/priceSheetFix.js'

const first = {
  total_rows: 5,
  updated: 1,
  created: 1,
  linked: 0,
  unchanged: 0,
  skipped: 3,
  variants_updated: 0,
  errors: [
    { row: 2, reason: 'الفئة غير موجودة', raw: 'مشروبت' },
    { row: 3, reason: 'السعر فارغ', raw: '' },
    { row: 5, reason: 'الفئة غير موجودة', raw: 'حلويه شرقيه' },
  ],
  unresolved_categories: [
    { value: 'مشروبت', reason: '…', rows: [2], suggestions: [{ id: 7, path: 'مشروبات' }] },
    { value: 'حلويه شرقيه', reason: '…', rows: [5], suggestions: [] },
  ],
  category_choices: [{ id: 7, path: 'مشروبات' }, { id: 9, path: 'حلويات' }],
}

test('a fixed value leaves the errors and the counts move to applied', () => {
  const merged = mergeFixReport(
    first,
    { total_rows: 1, updated: 0, created: 1, skipped: 0, errors: [], unresolved_categories: [] },
    { categoryMap: { مشروبت: 7 }, rows: [2] },
  )

  assert.equal(merged.created, 2)
  assert.equal(merged.updated, 1)
  assert.equal(merged.skipped, 2)
  assert.equal(merged.total_rows, 5)
  assert.deepEqual(merged.errors.map((e) => e.row), [3, 5])
  assert.deepEqual(merged.unresolved_categories.map((g) => g.value), ['حلويه شرقيه'])
  assert.equal(merged.category_choices, first.category_choices)
})

test('a row that still fails comes back, in row order', () => {
  const merged = mergeFixReport(
    first,
    {
      total_rows: 2,
      updated: 1,
      skipped: 1,
      errors: [{ row: 2, reason: 'تعذّر حفظ المنتج', raw: '2' }],
      unresolved_categories: [],
    },
    { categoryMap: { مشروبت: 7, 'حلويه شرقيه': 9 }, rows: [2, 5] },
  )

  assert.equal(merged.updated, 2)
  assert.equal(merged.skipped, 2)
  assert.deepEqual(merged.errors.map((e) => e.row), [2, 3])
  assert.deepEqual(merged.unresolved_categories, [])
})
