import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import {
  buildCurrencyConversionPayload,
  normalizeCurrencyConversion,
  parseExchangeRate,
} from '../src/utils/storeCurrency.js'

test('the preview and the conversion name the currency the user saw', () => {
  assert.deepEqual(buildCurrencyConversionPayload({ from: 'syp', to: 'usd', dryRun: true }), {
    target_currency: 'USD',
    expected_current_currency: 'SYP',
    dry_run: true,
  })
  assert.deepEqual(buildCurrencyConversionPayload({ from: 'USD', to: 'SYP', exchangeRate: 11850 }), {
    target_currency: 'SYP',
    expected_current_currency: 'USD',
    exchange_rate: 11850,
    dry_run: false,
  })
})

test('the preview reads as the dialog shows it', () => {
  const effect = normalizeCurrencyConversion({
    from_currency: 'SYP',
    to_currency: 'USD',
    exchange_rate_used: '11850.00',
    products_updated: 12,
    offers_cleared: 1,
    sample: [{ kind: 'product', id: 5, name: 'قميص', before: 118500, after: 10 }],
  })
  assert.deepEqual([effect.from, effect.to, effect.exchangeRate, effect.products, effect.variants, effect.offersCleared], [
    'SYP', 'USD', 11850, 12, 0, 1,
  ])
  assert.deepEqual(effect.sample, [{ key: 'product:5', name: 'قميص', before: 118500, after: 10 }])
  assert.deepEqual(normalizeCurrencyConversion(null).sample, [])
})

test('a typed rate is above zero with at most two decimals', () => {
  assert.equal(parseExchangeRate(' 11850.555 '), 11850.56)
  for (const value of ['', null, '0', '-5', '0.001', 'abc', '10000000000']) {
    assert.equal(parseExchangeRate(value), null, String(value))
  }
})

test('both languages have the dialog\'s texts', () => {
  const texts = ['ar', 'en'].map((lang) =>
    JSON.parse(readFileSync(new URL(`../src/locales/${lang}/pages.json`, import.meta.url), 'utf8')),
  )
  const dialog = readFileSync(new URL('../src/components/stores/StoreCurrencyModal.jsx', import.meta.url), 'utf8')
  const keys = [...dialog.matchAll(/'stores\.convertCurrency\.(\w+)'/g)].map((m) => m[1])
  assert.ok(keys.length > 5)
  for (const { stores } of texts) for (const key of keys) assert.ok(stores.convertCurrency[key], key)
})
