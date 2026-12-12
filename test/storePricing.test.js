import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildPriceChangePayload,
  buildStoreOfferPayload,
  formatSignedPercent,
  formatStorePrice,
  normalizeAdjustments,
  normalizePriceChangeResult,
  normalizeStoreOfferResult,
  normalizeUndoResult,
  parsePriceChangePercent,
  roundStepsFor,
} from '../src/utils/storePricing.js'

test('a raise goes up to 1000%, a cut stays under 100%, two decimals at most', () => {
  assert.equal(parsePriceChangePercent('increase', 10), 10)
  assert.equal(parsePriceChangePercent('increase', '7,5'), 7.5)
  assert.equal(parsePriceChangePercent('increase', 7.1), 7.1)
  assert.equal(parsePriceChangePercent('increase', 1000), 1000)
  assert.equal(parsePriceChangePercent('increase', 1000.01), null)
  assert.equal(parsePriceChangePercent('decrease', 99.99), 99.99)
  assert.equal(parsePriceChangePercent('decrease', 100), null)
  assert.equal(parsePriceChangePercent('increase', 10.555), null)
  for (const bad of [0, -5, '', null, 'abc', Number.NaN]) {
    assert.equal(parsePriceChangePercent('increase', bad), null)
  }
  assert.equal(parsePriceChangePercent('sideways', 10), null)
})

test('the payload carries the rounding and the retry guard only when set', () => {
  assert.deepEqual(buildPriceChangePayload({ direction: 'increase', percent: 10 }), {
    direction: 'increase',
    percent: 10,
  })
  assert.deepEqual(
    buildPriceChangePayload({ direction: 'decrease', percent: 5, roundTo: 100, expectedLastAdjustmentId: 0 }),
    { direction: 'decrease', percent: 5, round_to: 100, expected_last_adjustment_id: 0 },
  )
  assert.equal('round_to' in buildPriceChangePayload({ direction: 'increase', percent: 5, roundTo: 0 }), false)
})

test('rounding steps follow the store currency', () => {
  assert.deepEqual(roundStepsFor('SYP'), [5, 10, 50, 100, 500, 1000])
  assert.deepEqual(roundStepsFor('usd'), [0.05, 0.1, 0.5, 1])
  assert.deepEqual(roundStepsFor(undefined), roundStepsFor('SYP'))
})

test('the preview result is normalized', () => {
  const result = normalizePriceChangeResult({
    currency: 'SYP',
    percent: 10,
    round_to: null,
    total: 3,
    updated: [1, '2'],
    skipped: [{ id: 3, name: 'x', reason: 'لا يوجد سعر' }],
    pending_updated: 1,
    bundles_updated: 2,
    sample: [{ id: 1, name: 'a', before: 1000, after: 1100, offer_before: 900, offer_after: 990 }],
    last_adjustment_id: 7,
  })
  assert.deepEqual(result.updated, [1, 2])
  assert.equal(result.lastAdjustmentId, 7)
  assert.equal(result.adjustmentId, null)
  assert.deepEqual(result.sample[0], {
    id: 1, name: 'a', before: 1000, after: 1100, offerBefore: 900, offerAfter: 990,
  })
  assert.equal(normalizePriceChangeResult(null).total, 0)
})

test('adjustments are normalized', () => {
  const rows = normalizeAdjustments([
    { id: 9, percent: 5, products_count: 3, can_undo: true },
    { id: 4, percent: -10, products_count: 2, reverted_at: '2026-12-12T10:00:00Z' },
  ])
  assert.equal(rows[0].id, 9)
  assert.equal(rows[0].canUndo, true)
  assert.equal(rows[1].revertedAt, '2026-12-12T10:00:00Z')
  assert.deepEqual(normalizeAdjustments(null), [])
})

test('store offer payload and results', () => {
  assert.deepEqual(buildStoreOfferPayload({ action: 'apply', discountType: 'percent', value: 15 }), {
    action: 'apply',
    discount_type: 'percent',
    value: 15,
  })
  assert.deepEqual(buildStoreOfferPayload({ action: 'remove', discountType: 'percent', value: 15 }), {
    action: 'remove',
  })
  assert.deepEqual(normalizeStoreOfferResult({ total: 2, updated: ['5'], skipped: [] }), {
    total: 2,
    updated: [5],
    skipped: [],
  })
  assert.deepEqual(normalizeUndoResult({ restored: [1], skipped: [], bundles_restored: 1 }), {
    restored: [1],
    skipped: [],
    bundlesRestored: 1,
  })
})

test('formatting', () => {
  assert.equal(formatSignedPercent(10), '+10%')
  assert.equal(formatSignedPercent(-7.5), '−7.5%')
  assert.equal(formatStorePrice(1100, 'SYP'), '1,100 ل.س')
  assert.equal(formatStorePrice(11.49, 'USD'), '$11.49')
  assert.equal(formatStorePrice(null, 'SYP'), '—')
})
