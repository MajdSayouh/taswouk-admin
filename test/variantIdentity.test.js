import assert from 'node:assert/strict'
import test from 'node:test'
import { mapApiVariantToRow } from '../src/utils/productVariants.js'
import {
  colorLabel,
  colorNameMap,
  filterRowsByQuery,
  optionGroupsFromRows,
  rowDisplayName,
  syncGroupsWithRows,
} from '../src/utils/variantBuilder.js'

// Shapes copied from live variants (v2.taswouk.com, 2026-12-14): a color code with the name the
// server derived for it, a size, and a phone-case model under the seller's own option key.
const pyjama = {
  id: 52986,
  product_id: 64506,
  price: 75000,
  status: 'active',
  stock_quantity: 999,
  attributes: [
    { attribute_key: 'color', attribute_key_ar: 'اللون', value_en: '#70A8AC', value_ar: 'أزرق مخضر' },
    { attribute_key: 'size', attribute_key_ar: 'المقاس', value_en: '2', value_ar: '' },
  ],
  images: [],
}
const phoneCase = {
  id: 53060,
  product_id: 64537,
  price: 30000,
  status: 'active',
  sku: 'CASE-A06',
  attributes: [{ attribute_key: 'samsung', attribute_key_ar: '', value_en: 'A06', value_ar: '' }],
  images: [{ id: 9, image: 'products/64537/a06.jpg' }],
}

test('a saved color keeps the name the server stored for its code', () => {
  const row = mapApiVariantToRow(pyjama)
  assert.equal(row.color, '#70A8AC')
  assert.equal(row.colorName, 'أزرق مخضر')
})

test('a color whose stored name is the value itself, or a code, has no separate name', () => {
  const named = mapApiVariantToRow({
    ...pyjama,
    attributes: [{ attribute_key: 'color', value_en: 'أحمر', value_ar: 'أحمر' }],
  })
  assert.equal(named.colorName, '')
  const coded = mapApiVariantToRow({
    ...pyjama,
    attributes: [{ attribute_key: 'color', value_en: '#FF0000', value_ar: '#FF0000' }],
  })
  assert.equal(coded.colorName, '')
})

test('a variant reads by its color name, not its code', () => {
  const rows = [mapApiVariantToRow(pyjama), mapApiVariantToRow(phoneCase)]
  const names = colorNameMap(rows)
  assert.equal(rowDisplayName(rows[0], names), 'أزرق مخضر / 2')
  assert.equal(rowDisplayName(rows[1], names), 'A06')
  assert.equal(colorLabel('#70a8ac', names), 'أزرق مخضر')
  assert.equal(colorLabel('#123456', names), '#123456')
})

test('the name also covers the declared code when the editor shows that instead', () => {
  const row = {
    ...mapApiVariantToRow({ ...pyjama, attributes: [{ attribute_key: 'color', value_en: 'Teal', value_ar: 'أزرق مخضر' }] }),
    color: '#70A8AC',
    canonicalColor: '#70A8AC',
  }
  assert.equal(colorLabel('#70A8AC', colorNameMap([row])), 'أزرق مخضر')
})

test('search finds a variant by name, code, number or SKU, ignoring Arabic letter forms', () => {
  const rows = [mapApiVariantToRow(pyjama), mapApiVariantToRow(phoneCase)]
  const names = colorNameMap(rows)
  const ids = (query) => filterRowsByQuery(rows, query, names).map((r) => r.variantId)
  assert.deepEqual(ids('ازرق'), [52986])
  assert.deepEqual(ids('مخضر 2'), [52986])
  assert.deepEqual(ids('#70a8'), [52986])
  assert.deepEqual(ids('53060'), [53060])
  assert.deepEqual(ids('#53060'), [53060])
  assert.deepEqual(ids('case-a06'), [53060])
  assert.deepEqual(ids('a06'), [53060])
  assert.deepEqual(ids('أحمر'), [])
  assert.equal(filterRowsByQuery(rows, '   ', names), rows)
})

test('values typed into a card join the options; nothing is removed', () => {
  const rows = [mapApiVariantToRow(pyjama)]
  const groups = optionGroupsFromRows(rows)
  const unchanged = syncGroupsWithRows(groups, rows)
  assert.equal(unchanged.changed, false)
  assert.equal(unchanged.groups, groups)

  const edited = [{ ...rows[0], size: '3' }, { ...rows[0], key: 'x', color: '#000000', size: '2', customAttributes: [{ key: 'a', name: 'الموديل', value: 'A06' }] }]
  const next = syncGroupsWithRows(groups, edited)
  assert.equal(next.changed, true)
  const byKey = Object.fromEntries(next.groups.map((g) => [g.key, g.values]))
  assert.deepEqual(byKey.color, ['#70A8AC', '#000000'])
  assert.deepEqual(byKey.size, ['2', '3'])
  assert.deepEqual(byKey.model, ['A06'])
  // The original groups object is left alone.
  assert.deepEqual(groups.find((g) => g.key === 'size').values, ['2'])
})
