import test from 'node:test'
import assert from 'node:assert/strict'

import {
  formatPreparationRange,
  parsePreparationRange,
} from '../src/views/stores/preparationRange.js'

const t = (key, opts) => `${key}:${JSON.stringify(opts ?? {})}`

test('a single time leaves the max empty', () => {
  assert.deepEqual(parsePreparationRange('30', ''), { error: null, min: 30, max: null })
})

test('a range keeps both ends', () => {
  assert.deepEqual(parsePreparationRange('30', '45'), { error: null, min: 30, max: 45 })
})

test('equal ends are one time', () => {
  assert.equal(parsePreparationRange('30', '30').max, null)
})

test('both empty means unspecified', () => {
  assert.deepEqual(parsePreparationRange('', ''), { error: null, min: null, max: null })
})

test('a max below the min is refused', () => {
  assert.equal(parsePreparationRange('45', '30').error, 'stores.validation.preparationRange')
})

test('a max without a min is refused', () => {
  assert.equal(parsePreparationRange('', '30').error, 'stores.validation.preparationMaxAlone')
})

test('out-of-range or fractional values are refused', () => {
  assert.equal(parsePreparationRange('2000', '').error, 'stores.validation.preparationTime')
  assert.equal(parsePreparationRange('10', '12.5').error, 'stores.validation.preparationTime')
})

test('the list shows a range or a single time', () => {
  assert.equal(formatPreparationRange(30, 45, t), 'restaurants.list.minutesRange:{"min":30,"max":45}')
  assert.equal(formatPreparationRange(30, null, t), 'restaurants.list.minutes:{"count":30}')
  assert.equal(formatPreparationRange(null, null, t), 'shared.emDash:{}')
})
