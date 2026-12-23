import assert from 'node:assert/strict'
import test from 'node:test'
import { mergeServerForm } from '../src/utils/formSync.js'
import { storeFormFromApi, storeUpdateFields } from '../src/views/stores/storeForm.js'

const raw = {
  name: 'متجر الياسمين',
  phone: '0991234567',
  address: 'حلب',
  description: 'وصف',
  currency: 'USD',
  exchange_rate: null,
  store_type: 'global',
  start_working_at: '09:00:00',
}
const parsed = { preparation: { min: null, max: null }, minimumOrder: 0 }

test('a background refetch keeps what is being typed and takes the rest', () => {
  const loaded = storeFormFromApi(raw)
  const typed = { ...loaded, name: 'اسم جديد', phone: '' }
  const merged = mergeServerForm(typed, loaded, storeFormFromApi({ ...raw, name: 'x', address: 'حمص' }))
  assert.equal(merged.name, 'اسم جديد')
  assert.equal(merged.phone, '')
  assert.equal(merged.address, 'حمص')
})

test('the first copy fills the form', () => {
  const fresh = storeFormFromApi(raw)
  assert.deepEqual(mergeServerForm({ name: 'قبل' }, null, fresh), fresh)
})

test('an emptied phone, address or description is sent as "", which clears it', () => {
  const body = storeUpdateFields({ ...storeFormFromApi(raw), phone: ' ', address: '', description: '' }, parsed)
  assert.equal(body.phone, '')
  assert.equal(body.address, '')
  assert.equal(body.description, '')
  assert.equal('governorate' in body, false)
})

test('the store save never carries a currency: the prices would keep their old numbers', () => {
  const body = storeUpdateFields(storeFormFromApi(raw), parsed)
  assert.equal('currency' in body, false)
  assert.equal(body.governorate, 'حلب')
  assert.equal(body.start_working_at, '09:00:00')
})
