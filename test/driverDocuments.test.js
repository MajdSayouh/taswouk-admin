import assert from 'node:assert/strict'
import test from 'node:test'
import {
  compareDocumentsStatus,
  documentsStatus,
  mapDriverDocument,
} from '../src/utils/driverDocuments.js'
import { mapDriverProfile } from '../src/utils/driverProfile.js'

test('those awaiting review sort first', () => {
  const sorted = ['none', 'approved', 'pending', 'rejected'].sort(compareDocumentsStatus)
  assert.deepEqual(sorted, ['pending', 'rejected', 'approved', 'none'])
})

test('a server without the field reads as no papers', () => {
  assert.equal(documentsStatus(undefined), 'none')
  const driver = mapDriverProfile({})
  assert.deepEqual(
    [driver.vehicleNumber, driver.documentsStatus, driver.avgDeliveryMinutes],
    ['', 'none', null],
  )
})

test('the profile carries the plate, the papers and the speed', () => {
  const driver = mapDriverProfile({
    vehicle_number: '123456', documents_status: 'pending', avg_delivery_minutes: 27,
  })
  assert.deepEqual(
    [driver.vehicleNumber, driver.documentsStatus, driver.avgDeliveryMinutes],
    ['123456', 'pending', 27],
  )
})

test('a paper of a type added later still has a name', () => {
  const doc = mapDriverDocument({ id: 1, type: 'passport', status: 'rejected', rejection_reason: ' x ' })
  assert.deepEqual([doc.type, doc.status, doc.rejectionReason], ['other', 'rejected', 'x'])
})
