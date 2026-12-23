import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildVariantBatch,
  buildVariantUpdatePayload,
  findDuplicateVariantCombo,
  isPlaceholderAttributeValue,
  mapApiVariantToRow,
  variantIdentityKey,
  variantUpdateFingerprint,
} from '../src/utils/productVariants.js'
import {
  addOptionValues,
  colorLabel,
  colorNameMap,
  missingCombinations,
  optionGroupsFromRows,
  rowDisplayName,
  rowOptionValue,
} from '../src/utils/variantBuilder.js'

// Products saved before the options builder (owner, 2026-12-17: «المنتجات القديمة أصبح التعديل
// عليها صعب جداً»). Shapes copied from live products on v2.taswouk.com.

function variant(id, attributes, price = 850) {
  return { id, product_id: 1, price, status: 'active', stock_quantity: 5, attributes, images: [] }
}

// 23948 «كنزة نص كم T-SHIRT»: two colors in M, L, XL, plus «مخصص» (the customer's own print)
// in «CUSTMIZED» only, at its own price.
function kanza() {
  const rows = [
    ...['Black', 'White'].flatMap((color, c) =>
      ['M', 'L', 'XL'].map((size, s) =>
        variant(100 + c * 3 + s, [
          { attribute_key: 'color', attribute_key_ar: '', value_en: color, value_ar: '' },
          { attribute_key: 'size', attribute_key_ar: '', value_en: size, value_ar: '' },
        ]),
      ),
    ),
    variant(
      200,
      [
        { attribute_key: 'color', attribute_key_ar: '', value_en: 'مخصص', value_ar: '' },
        { attribute_key: 'size', attribute_key_ar: '', value_en: 'CUSTMIZED', value_ar: '' },
      ],
      250,
    ),
  ].map((v) => mapApiVariantToRow(v))
  return { rows, groups: optionGroupsFromRows(rows) }
}

test('a «—» value names nothing: the variant reads by its Arabic value (10750, shampoo types)', () => {
  assert.equal(isPlaceholderAttributeValue(' — '), true)
  assert.equal(isPlaceholderAttributeValue('M'), false)
  const rows = ['لعلاج تلف الشعر', 'ضد تساقط الشعر'].map((type, i) =>
    mapApiVariantToRow(
      variant(14429 + i, [{ attribute_key: 'type', attribute_key_ar: 'نوع', value_en: '—', value_ar: type }], 450),
    ),
  )
  assert.deepEqual(rows.map((row) => rowDisplayName(row, new Map())), ['لعلاج تلف الشعر', 'ضد تساقط الشعر'])
  assert.notEqual(variantIdentityKey(rows[0]), variantIdentityKey(rows[1]))
  // Saving used to stop at «مكرر»: every row read «—».
  assert.equal(findDuplicateVariantCombo(rows), null)
})

test('a price change leaves the options as stored; changing an option sends them', () => {
  const row = mapApiVariantToRow(
    variant(51, [{ attribute_key: 'color', attribute_key_ar: 'اللون', value_en: 'Black', value_ar: 'أسود' }]),
  )
  const priced = buildVariantUpdatePayload({ ...row, price: '900' })
  assert.equal(priced.price, 900)
  // Resending would have written «Black» / «» — the Arabic name was lost on a price edit.
  assert.equal('attributes' in priced, false)

  const recolored = buildVariantUpdatePayload({ ...row, color: 'White' })
  assert.deepEqual(
    recolored.attributes.map((a) => [a.key, a.value_en]),
    [['color', 'White']],
  )
})

test('a price change leaves the stock alone: orders may have taken some since the page opened', () => {
  const row = mapApiVariantToRow(variant(52, [{ attribute_key: 'color', value_en: 'Black' }]))
  assert.equal('stock_quantity' in buildVariantUpdatePayload({ ...row, price: '900' }), false)
  assert.equal(buildVariantUpdatePayload({ ...row, stock_quantity: '0' }).stock_quantity, 0)
  assert.equal(buildVariantUpdatePayload({ ...row, stock_quantity: '12' }).stock_quantity, 12)
})

test('an untouched old product saves nothing; one edited variant saves alone', () => {
  const { rows } = kanza()
  const baseline = new Map(rows.map((row) => [row.variantId, variantUpdateFingerprint(row)]))
  const ids = rows.map((row) => row.variantId)
  const untouched = buildVariantBatch(rows, { keptIds: ids, serverIds: ids, baseline })
  assert.deepEqual(untouched.payload, { create: [], update: [], delete: [] })

  const edited = rows.map((row) => (row.variantId === 200 ? { ...row, price: '300' } : row))
  const { payload } = buildVariantBatch(edited, { keptIds: ids, serverIds: ids, baseline })
  assert.deepEqual(payload.update.map((u) => [u.id, u.price, 'attributes' in u]), [[200, 300, false]])
})

test('two codes with one approximate name read apart (62423: two «بيج غامق»)', () => {
  const rows = [
    ['#000000', 'أسود'],
    ['#FFECB8', 'بيج غامق'],
    ['#F2D2A6', 'بيج غامق'],
  ].map(([code, name], i) =>
    mapApiVariantToRow(variant(51420 + i, [{ attribute_key: 'color', value_en: code, value_ar: name }], 450)),
  )
  const names = colorNameMap(rows)
  assert.equal(colorLabel('#000000', names), 'أسود')
  assert.equal(colorLabel('#FFECB8', names), 'بيج غامق · \u2066#FFECB8\u2069')
  assert.equal(colorLabel('#f2d2a6', names), 'بيج غامق · \u2066#F2D2A6\u2069')
  const shown = rows.map((row) => rowDisplayName(row, names))
  assert.equal(new Set(shown).size, 3)
})

test('a product that leaves combinations out on purpose is recognised at opening', () => {
  const state = kanza()
  // Black and White in «CUSTMIZED», «مخصص» in M, L, XL: never meant to exist.
  assert.equal(missingCombinations(state).length, 5)
})

test('a new color follows the existing variants: M, L, XL — not «CUSTMIZED»', () => {
  const state = kanza()
  const colors = state.groups.find((g) => g.key === 'color')
  const sizes = state.groups.find((g) => g.key === 'size')
  const next = addOptionValues(state, colors.id, ['أحمر'], { price: '850' }, { followPattern: true })
  assert.equal(next.error, null)
  assert.equal(next.added, 3)
  const red = next.rows.filter((row) => row.color === 'أحمر')
  assert.deepEqual(red.map((row) => rowOptionValue(row, sizes)), ['M', 'L', 'XL'])
  assert.ok(red.every((row) => row.variantId == null && row.price === '850'))
  // A new product (or one with every combination) still gets every combination.
  const everywhere = addOptionValues(state, colors.id, ['أحمر'], { price: '850' })
  assert.equal(everywhere.added, 4)
})

test('a new size follows the existing variants: every color but «مخصص»', () => {
  const state = kanza()
  const sizes = state.groups.find((g) => g.key === 'size')
  const next = addOptionValues(state, sizes.id, ['XXL'], { price: '850' }, { followPattern: true })
  assert.deepEqual(
    next.rows.filter((row) => row.size === 'XXL').map((row) => row.color),
    ['Black', 'White'],
  )
})

test('without a clear pattern a new value gets every combination', () => {
  const rows = [
    variant(1, [
      { attribute_key: 'color', value_en: 'Red' },
      { attribute_key: 'size', value_en: 'S' },
    ]),
    variant(2, [
      { attribute_key: 'color', value_en: 'Blue' },
      { attribute_key: 'size', value_en: 'L' },
    ]),
  ].map((v) => mapApiVariantToRow(v))
  const state = { rows, groups: optionGroupsFromRows(rows) }
  const colors = state.groups.find((g) => g.key === 'color')
  const next = addOptionValues(state, colors.id, ['Green'], { price: '1' }, { followPattern: true })
  assert.deepEqual(
    next.rows.filter((row) => row.color === 'Green').map((row) => row.size).sort(),
    ['L', 'S'],
  )
})

test('«+ مخصص» on a T-shirt sold in every size gives the customized color every size', () => {
  const rows = ['M', 'L'].map((size, i) =>
    mapApiVariantToRow(
      variant(i + 1, [
        { attribute_key: 'color', value_en: 'Black' },
        { attribute_key: 'size', value_en: size },
      ]),
    ),
  )
  const state = { rows, groups: optionGroupsFromRows(rows) }
  const colors = state.groups.find((g) => g.key === 'color')
  const next = addOptionValues(state, colors.id, ['مخصص'], { price: '850' })
  assert.deepEqual(
    next.rows.filter((row) => row.color === 'مخصص').map((row) => row.size),
    ['M', 'L'],
  )
  assert.ok(next.groups.find((g) => g.key === 'color').values.includes('مخصص'))
})
