import assert from 'node:assert/strict'
import test from 'node:test'
import { mapStoreFromApi } from '../src/models/Store.js'
import {
  hasStoreLocation,
  matchesLocationFilter,
  needsStoreLocation,
} from '../src/utils/storeLocation.js'

test('a store has a location only with both coordinates', () => {
  assert.equal(hasStoreLocation({ latitude: 34.73, longitude: 36.71 }), true)
  assert.equal(hasStoreLocation({ latitude: '34.73', longitude: '36.71' }), true)
  assert.equal(hasStoreLocation({ latitude: 34.73, longitude: null }), false)
  assert.equal(hasStoreLocation({ latitude: '', longitude: '' }), false)
  assert.equal(hasStoreLocation({}), false)
  assert.equal(hasStoreLocation(null), false)
})

test('(0, 0) counts as no location, as the backend stores it', () => {
  assert.equal(hasStoreLocation({ latitude: 0, longitude: 0 }), false)
  assert.equal(hasStoreLocation({ latitude: 0, longitude: 36.7 }), true)
})

test('the mapped row carries hasLocation', () => {
  assert.equal(mapStoreFromApi({ id: 1, latitude: 34.7, longitude: 36.7 }).hasLocation, true)
  assert.equal(mapStoreFromApi({ id: 1 }).hasLocation, false)
  assert.equal(mapStoreFromApi(null).hasLocation, false)
})

test('a global store is never flagged as missing a location', () => {
  assert.equal(needsStoreLocation({ storeType: 'global', hasLocation: false }), false)
  assert.equal(needsStoreLocation({ storeType: 'syrian', hasLocation: false }), true)
  assert.equal(needsStoreLocation({ storeType: 'restaurant', hasLocation: true }), false)
})

test('the location filter', () => {
  const located = { storeType: 'syrian', hasLocation: true }
  const missing = { storeType: 'restaurant', hasLocation: false }
  const global = { storeType: 'global', hasLocation: false }
  const rows = [located, missing, global]
  assert.deepEqual(rows.filter((r) => matchesLocationFilter('all', r)), rows)
  assert.deepEqual(rows.filter((r) => matchesLocationFilter('yes', r)), [located])
  assert.deepEqual(rows.filter((r) => matchesLocationFilter('no', r)), [missing])
})
