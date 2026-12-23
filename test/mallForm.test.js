import assert from 'node:assert/strict'
import test from 'node:test'
import { buildMallUpdatePayload } from '../src/models/Mall.js'
import { isStoredMallPrice, mapMallProductAssignmentFromApi } from '../src/models/MallProductAssignment.js'

test('an emptied mall text is sent as "", which clears it', () => {
  const body = buildMallUpdatePayload({ name: 'مول', phone: '', address: ' ', description: '', contact_email: '' })
  for (const key of ['phone', 'address', 'description', 'contact_email']) assert.equal(body[key], '', key)
  assert.equal(body.name, 'مول')
})

test('a search hit of a dollar mall is priced in liras: not a price to edit and save', () => {
  const row = (currency) => mapMallProductAssignmentFromApi({ id: 1, price: 118500, currency })
  assert.equal(isStoredMallPrice(row('SYP'), 'USD'), false)
  assert.equal(isStoredMallPrice(row('USD'), 'usd'), true)
  assert.equal(isStoredMallPrice(row('SYP'), 'SYP'), true)
  assert.equal(isStoredMallPrice(row(undefined), 'USD'), true)
})
