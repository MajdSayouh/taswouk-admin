import assert from 'node:assert/strict'
import test from 'node:test'
import {
  addMissingCombinations,
  addOptionGroup,
  addOptionValues,
  applyBulkChange,
  combinationCount,
  declaredOptionsFromGroups,
  filterRowsByOptions,
  isOfferNotBelowPrice,
  missingCombinations,
  optionGroupsFromRows,
  optionKeyForName,
  removeOptionGroup,
  removeOptionValue,
  renameOptionGroup,
  renameOptionValue,
  rowOptionValue,
  sortRowsByOptions,
  splitOptionValues,
} from '../src/utils/variantBuilder.js'
import {
  buildVariantAttributes,
  buildVariantBatch,
  findDuplicateVariantCombo,
  mapApiVariantToRow,
  validateCustomAttributes,
  variantUpdateFingerprint,
} from '../src/utils/productVariants.js'

const MODELS = ['iPhone 13', 'iPhone 14', 'iPhone 15']
const COLORS = ['أسود', 'أحمر']

function phoneCase() {
  let state = { rows: [], groups: [] }
  state = addOptionGroup(state, 'الموديل')
  state = addOptionValues(state, state.groupId, MODELS, { price: '25000' })
  state = addOptionGroup(state, 'اللون')
  state = addOptionValues(state, state.groupId, COLORS, { price: '25000' })
  return state
}

function valuesOf(state, row) {
  return state.groups.map((g) => rowOptionValue(row, g))
}

test('a pasted list splits on commas, Arabic commas and new lines, without repeats', () => {
  assert.deepEqual(splitOptionValues('iPhone 13، iPhone 14,iPhone 15\nGalaxy S24\r\n\tiphone 13 ;'), [
    'iPhone 13',
    'iPhone 14',
    'iPhone 15',
    'Galaxy S24',
  ])
  assert.deepEqual(splitOptionValues('  '), [])
})

test('option names map to the keys the apps know, and spaces become underscores', () => {
  assert.equal(optionKeyForName('اللون'), 'color')
  assert.equal(optionKeyForName('Colour'), 'color')
  assert.equal(optionKeyForName('المقاس'), 'size')
  assert.equal(optionKeyForName('الموديل'), 'model')
  assert.equal(optionKeyForName('نوع الحماية'), 'نوع_الحماية')
  assert.equal(optionKeyForName('9 lives'), '')
  assert.equal(optionKeyForName(''), '')
})

test('models × colors make every combination, each with the default price', () => {
  const state = phoneCase()
  assert.equal(state.rows.length, 6)
  assert.equal(combinationCount(state.groups), 6)
  const combos = state.rows.map((row) => valuesOf(state, row).join(' / '))
  assert.equal(new Set(combos).size, 6)
  assert.ok(combos.includes('iPhone 15 / أحمر'))
  assert.ok(state.rows.every((row) => row.price === '25000' && row.variantId == null))
  assert.equal(findDuplicateVariantCombo(state.rows), null)
})

test('15 models × 5 colors is 75 rows from two pasted lists', () => {
  let state = { rows: [], groups: [] }
  state = addOptionGroup(state, 'الموديل')
  const models = Array.from({ length: 15 }, (_, i) => `Model ${i + 1}`)
  state = addOptionValues(state, state.groupId, splitOptionValues(models.join('\n')), { price: 9 })
  state = addOptionGroup(state, 'اللون')
  state = addOptionValues(state, state.groupId, splitOptionValues('أسود، أحمر، أزرق، شفاف، وردي'), {
    price: 9,
  })
  assert.equal(state.rows.length, 75)
  assert.equal(findDuplicateVariantCombo(state.rows), null)
})

test('a new value adds only its own combinations, and repeats are ignored', () => {
  let state = phoneCase()
  const colorGroup = state.groups[1]
  state = addOptionValues(state, colorGroup.id, ['أزرق', 'أحمر', ' أزرق '], { price: '1' })
  assert.equal(state.added, 3)
  assert.equal(state.rows.length, 9)
  assert.deepEqual(state.groups[1].values, ['أسود', 'أحمر', 'أزرق'])
})

test('the first value of a new option goes to the existing variants instead of duplicating them', () => {
  let state = { rows: [], groups: [] }
  state = addOptionGroup(state, 'اللون')
  state = addOptionValues(state, state.groupId, ['أسود', 'أحمر'])
  const keys = state.rows.map((row) => row.key)
  state = addOptionGroup(state, 'الموديل')
  state = addOptionValues(state, state.groupId, ['iPhone 13', 'iPhone 14'])
  assert.equal(state.rows.length, 4)
  // The two original rows (saved variants keep their id) now carry iPhone 13.
  const originals = state.rows.filter((row) => keys.includes(row.key))
  assert.deepEqual(
    originals.map((row) => valuesOf(state, row)),
    [
      ['أسود', 'iPhone 13'],
      ['أحمر', 'iPhone 13'],
    ],
  )
})

test('removing a value removes its variants; removing the last one drops the option only', () => {
  let state = phoneCase()
  state = removeOptionValue(state, state.groups[0].id, 'iPhone 14')
  assert.equal(state.rows.length, 4)
  assert.deepEqual(state.groups[0].values, ['iPhone 13', 'iPhone 15'])

  state = removeOptionValue(state, state.groups[1].id, 'أحمر')
  state = removeOptionValue(state, state.groups[1].id, 'أسود')
  assert.equal(state.groups.length, 1)
  assert.equal(state.rows.length, 2)
  assert.ok(state.rows.every((row) => row.color === ''))
})

test('the only option of a product with variants cannot be removed', () => {
  let state = { rows: [], groups: [] }
  state = addOptionGroup(state, 'الموديل')
  state = addOptionValues(state, state.groupId, ['iPhone 13'])
  const after = removeOptionValue(state, state.groups[0].id, 'iPhone 13')
  assert.equal(after.error, 'lastOption')
  assert.equal(after.rows.length, 1)
})

test('removing a whole option keeps the variants of its first value', () => {
  let state = phoneCase()
  state = removeOptionGroup(state, state.groups[1].id)
  assert.equal(state.groups.length, 1)
  assert.equal(state.rows.length, 3)
  assert.equal(findDuplicateVariantCombo(state.rows), null)
})

test('fixing a value spelling renames it on every variant', () => {
  let state = phoneCase()
  state = renameOptionValue(state, state.groups[0].id, 'iPhone 13', 'iPhone 13 Pro')
  assert.equal(state.error, null)
  assert.equal(state.rows.filter((row) => rowOptionValue(row, state.groups[0]) === 'iPhone 13 Pro').length, 2)
  assert.equal(renameOptionValue(state, state.groups[0].id, 'iPhone 14', 'iphone 15').error, 'duplicateValue')
})

test('renaming an option moves every value under the new name', () => {
  let state = phoneCase()
  state = renameOptionGroup(state, state.groups[0].id, 'النوع')
  assert.equal(state.error, null)
  assert.equal(state.groups[0].key, 'type')
  const attrs = buildVariantAttributes(state.rows[0])
  assert.deepEqual(
    attrs.map((a) => [a.key, a.key_ar]),
    [
      ['color', 'اللون'],
      ['type', 'النوع'],
    ],
  )
  assert.equal(renameOptionGroup(state, state.groups[0].id, 'اللون').error, 'duplicateName')
})

test('a custom option with a space saves under its underscored key with an Arabic title', () => {
  let state = { rows: [], groups: [] }
  state = addOptionGroup(state, 'نوع الحماية')
  state = addOptionValues(state, state.groupId, ['مطاطي'], { price: 5 })
  const [row] = state.rows
  assert.equal(validateCustomAttributes(row.customAttributes), null)
  assert.deepEqual(buildVariantAttributes(row), [
    { key: 'نوع_الحماية', value_en: 'مطاطي', sort_order: 0, key_ar: 'نوع الحماية' },
  ])
})

test('the declared colors/sizes follow the color and size options', () => {
  let state = phoneCase()
  assert.deepEqual(declaredOptionsFromGroups(state.groups), { colors: COLORS, sizes: [] })
})

test('variants loaded from the API rebuild their options', () => {
  const rows = [
    mapApiVariantToRow({
      id: 1,
      price: 10,
      attributes: [
        { attribute_key: 'color', value_en: 'أحمر' },
        { attribute_key: 'model', attribute_key_ar: 'الموديل', value_en: 'iPhone 13' },
      ],
    }),
    mapApiVariantToRow({
      id: 2,
      price: 10,
      attributes: [
        { attribute_key: 'color', value_en: 'أسود' },
        { attribute_key: 'model', attribute_key_ar: 'الموديل', value_en: 'iPhone 13' },
      ],
    }),
  ]
  const groups = optionGroupsFromRows(rows)
  assert.deepEqual(
    groups.map((g) => [g.key, g.name, g.values]),
    [
      ['model', 'الموديل', ['iPhone 13']],
      ['color', 'اللون', ['أحمر', 'أسود']],
    ],
  )
  // A new model joins the saved variants without touching them.
  const state = addOptionValues({ rows, groups }, groups[0].id, ['iPhone 14'], { price: 10 })
  assert.equal(state.rows.length, 4)
  assert.equal(state.rows.filter((row) => row.variantId != null).length, 2)
})

test('the legacy «ستاندر» variant loses its placeholders once it gets a real option', () => {
  const legacy = mapApiVariantToRow({
    id: 7,
    price: 10,
    attributes: [
      { attribute_key: 'color', value_en: 'ستاندر' },
      { attribute_key: 'size', value_en: 'ستاندر' },
    ],
  })
  assert.equal(legacy.hasLegacyStandardAttribute, true)
  const groups = optionGroupsFromRows([legacy])
  assert.deepEqual(groups, [])
  let state = addOptionGroup({ rows: [legacy], groups }, 'الموديل')
  state = addOptionValues(state, state.groupId, ['iPhone 13'])
  assert.deepEqual(buildVariantAttributes(state.rows[0]).map((a) => a.key), ['model'])
})

test('filters, bulk edits and the offer check', () => {
  let state = phoneCase()
  const modelGroup = state.groups[0]
  const shown = filterRowsByOptions(state.rows, state.groups, { [modelGroup.id]: 'iphone 14' })
  assert.equal(shown.length, 2)
  const keys = new Set(shown.map((row) => row.key))
  let rows = applyBulkChange(state.rows, keys, { price: 30000, stock: 4, offerPrice: 27000 })
  const changed = rows.filter((row) => keys.has(row.key))
  assert.ok(changed.every((row) => row.price === '30000' && row.stock_quantity === '4' && row.is_offer))
  assert.ok(rows.filter((row) => !keys.has(row.key)).every((row) => row.price === '25000'))
  rows = applyBulkChange(rows, keys, { clearOffer: true, status: 'inactive' })
  assert.ok(rows.filter((row) => keys.has(row.key)).every((row) => !row.is_offer && row.status === 'inactive'))
  assert.equal(isOfferNotBelowPrice({ is_offer: true, price: '100', compare_price: '100' }), true)
  assert.equal(isOfferNotBelowPrice({ is_offer: true, price: '100', compare_price: '90' }), false)
})

test('one batch body creates the new rows, updates the changed ones and deletes the removed', () => {
  const saved = [1, 2, 3].map((id) =>
    mapApiVariantToRow({ id, price: 10, attributes: [{ attribute_key: 'color', value_en: `c${id}` }] }),
  )
  const baseline = new Map(saved.map((row) => [row.variantId, variantUpdateFingerprint(row)]))
  const edited = { ...saved[0], price: '12' }
  const fresh = { ...saved[2], variantId: null, key: 'new', color: 'c4', status: 'inactive' }
  const { payload, createRows, updateRows } = buildVariantBatch([edited, saved[1], fresh], {
    keptIds: [1, 2],
    serverIds: [1, 2, 3],
    baseline,
  })
  assert.deepEqual(payload.delete, [3])
  assert.deepEqual(payload.update.map((u) => [u.id, u.price]), [[1, 12]])
  assert.equal(payload.create.length, 1)
  assert.equal(payload.create[0].status, 'inactive')
  assert.equal(createRows[0], fresh)
  assert.equal(updateRows[0], edited)
})

test('combinations deleted by mistake can be added back in one go', () => {
  let state = phoneCase()
  const modelGroup = state.groups[0]
  const dropped = state.rows.filter((row) => rowOptionValue(row, modelGroup) === 'iPhone 14')
  state = { ...state, rows: state.rows.filter((row) => !dropped.includes(row)) }
  assert.equal(missingCombinations(state).length, 2)
  state = addMissingCombinations(state, { price: '1' })
  assert.equal(state.added, 2)
  assert.equal(state.rows.length, 6)
  assert.equal(missingCombinations(state).length, 0)
})

test('the table lists every color of one model together', () => {
  const state = phoneCase()
  const sorted = sortRowsByOptions(state.rows, state.groups)
  assert.deepEqual(
    sorted.map((row) => valuesOf(state, row).join(' / ')),
    [
      'iPhone 13 / أسود',
      'iPhone 13 / أحمر',
      'iPhone 14 / أسود',
      'iPhone 14 / أحمر',
      'iPhone 15 / أسود',
      'iPhone 15 / أحمر',
    ],
  )
})
