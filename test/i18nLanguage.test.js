import assert from 'node:assert/strict'
import test from 'node:test'
import i18next from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { LANGUAGE_STORAGE_KEY, i18nOptions } from '../src/i18n/i18nOptions.js'

// The detector reads window.localStorage; give it one we can look into.
const data = new Map()
globalThis.window = {
  localStorage: {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  },
}

async function startApp() {
  const instance = i18next.createInstance()
  await instance.use(LanguageDetector).init({
    ...i18nOptions,
    resources: { ar: { common: { hi: 'مرحبا' } }, en: { common: { hi: 'Hi' } } },
  })
  return instance
}

test('no fixed language: it would override what the user picked', () => {
  assert.equal('lng' in i18nOptions, false)
  assert.equal(i18nOptions.fallbackLng, 'ar')
  assert.deepEqual(i18nOptions.detection.order, ['localStorage'])
  assert.deepEqual(i18nOptions.detection.caches, ['localStorage'])
})

test('a first visit is in Arabic', async () => {
  data.clear()
  const app = await startApp()
  assert.equal(app.language, 'ar')
  assert.equal(app.t('hi'), 'مرحبا')
})

test('picking English is remembered after a reload', async () => {
  data.clear()
  const first = await startApp()
  await first.changeLanguage('en')
  assert.equal(data.get(LANGUAGE_STORAGE_KEY), 'en')

  const reloaded = await startApp()
  assert.equal(reloaded.language, 'en')
  assert.equal(reloaded.t('hi'), 'Hi')
})

test('switching back to Arabic is remembered too', async () => {
  data.clear()
  data.set(LANGUAGE_STORAGE_KEY, 'en')
  const app = await startApp()
  await app.changeLanguage('ar')
  assert.equal((await startApp()).language, 'ar')
})

test('a stored language the dashboard does not have falls back to Arabic', async () => {
  data.clear()
  data.set(LANGUAGE_STORAGE_KEY, 'fr')
  assert.equal((await startApp()).resolvedLanguage, 'ar')
})
