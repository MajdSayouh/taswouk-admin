import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CANCEL_REASON_MAX_LENGTH,
  cleanCancelReason,
  isCancelReasonValid,
  rowsEmptiedByRemoval,
} from '../src/utils/adminCancelReason.js'

test('the reason is sent trimmed', () => {
  assert.equal(cleanCancelReason('  الزبون لم يرد  '), 'الزبون لم يرد')
  assert.equal(cleanCancelReason(null), '')
  assert.equal(cleanCancelReason(12), '')
})

test('a reason is required and at most 500 characters', () => {
  assert.equal(isCancelReasonValid('نفد المخزون'), true)
  assert.equal(isCancelReasonValid(''), false)
  assert.equal(isCancelReasonValid('   \n '), false)
  assert.equal(isCancelReasonValid(undefined), false)
  assert.equal(isCancelReasonValid('ا'.repeat(CANCEL_REASON_MAX_LENGTH)), true)
  assert.equal(isCancelReasonValid(` ${'ا'.repeat(CANCEL_REASON_MAX_LENGTH)} `), true)
  assert.equal(isCancelReasonValid('ا'.repeat(CANCEL_REASON_MAX_LENGTH + 1)), false)
})

const line = (key, orderId) => ({ key, orderId })
const order = [line('a', 1), line('b', 1), line('c', 2)]

test('removing some lines of a row cancels nothing', () => {
  assert.deepEqual(rowsEmptiedByRemoval(order, [line('a', 1)]), [])
})

test('removing every line of a row cancels that row', () => {
  assert.deepEqual(rowsEmptiedByRemoval(order, [line('c', 2)]), ['2'])
  assert.deepEqual(rowsEmptiedByRemoval(order, [line('a', 1), line('b', 1)]), ['1'])
  assert.deepEqual(rowsEmptiedByRemoval(order, order), ['1', '2'])
})

test('a row is matched however its id is typed', () => {
  assert.deepEqual(rowsEmptiedByRemoval([line('a', '7')], [line('a', 7)]), ['7'])
})

test('lines with no row are left out', () => {
  assert.deepEqual(rowsEmptiedByRemoval([line('x', null), line('a', 1)], [line('x', null)]), [])
  assert.deepEqual(rowsEmptiedByRemoval(order, []), [])
})
