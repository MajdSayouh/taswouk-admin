import assert from 'node:assert/strict'
import test from 'node:test'
import {
  mapSignupCodes,
  readSignupFilters,
  signupCodesParams,
  writeSignupFilters,
} from '../src/utils/signupCodes.js'

const read = (qs) => readSignupFilters(new URLSearchParams(qs))

test('the bare page lists who got no code', () => {
  assert.deepEqual(read(''), { status: 'not_delivered', search: '', page: 1 })
  assert.equal(writeSignupFilters(read('')).toString(), '')
  assert.deepEqual(read('status=drop&page=-1'), read(''))
})

test('filters round-trip through the URL', () => {
  const filters = read('status=all&q=sam&page=2')
  assert.deepEqual(filters, { status: 'all', search: 'sam', page: 2 })
  assert.deepEqual(read(writeSignupFilters(filters).toString()), filters)
})

test('«all» sends no status, the rest name theirs', () => {
  assert.deepEqual(signupCodesParams(read('status=all&q=%20sam%20')), { search: 'sam', page: 1, page_size: 20 })
  assert.equal(signupCodesParams(read('')).status, 'not_delivered')
})

test('maps the response; a refused signup has no account', () => {
  const body = mapSignupCodes({
    total: 1,
    counts: { not_delivered: 1, delivered: 2, waiting: 0, unknown: 3 },
    items: [{
      user_id: null, name: ' ليلى ', phone: '0990000001', role: 'CUSTOMER', governorate: 'حمص',
      status: 'not_delivered', codes_sent: 0, codes_delivered: 0, sends_refused: 2,
      last_attempt_at: '2026-12-19T10:00:00Z',
    }],
  })
  assert.equal(body.counts.all, 6)
  assert.equal(body.items[0].userId, null)
  assert.equal(body.items[0].name, 'ليلى')
  assert.equal(body.items[0].sendsRefused, 2)
  assert.deepEqual(mapSignupCodes(null).items, [])
})
