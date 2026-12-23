// A key missing from one language shows on screen as the key itself («mallCategories.logo»).
import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, readdirSync } from 'node:fs'

const SRC = new URL('../src/', import.meta.url)
const NAMESPACES = ['pages', 'common']
const locales = Object.fromEntries(
  ['ar', 'en'].map((lang) => [
    lang,
    NAMESPACES.map((ns) => JSON.parse(readFileSync(new URL(`locales/${lang}/${ns}.json`, SRC), 'utf8'))),
  ]),
)
const PLURAL = /_(zero|one|two|few|many|other)$/

function has(tree, key) {
  const path = key.split('.')
  const last = path.pop()
  const parent = path.reduce((node, part) => node?.[part], tree)
  if (parent == null || typeof parent !== 'object') return false
  return Object.keys(parent).some((name) => name.replace(PLURAL, '') === last || name === last)
}

/** Keys written out in the code: t('a.b'), t(x ? 'a.b' : 'a.c'). */
function writtenKeys(code) {
  const keys = []
  for (const [, call] of code.matchAll(/\bt\(((?:[^'"`(){}]*\?[^'"`(){}]*)?'[^']+'(?:\s*:\s*'[^']+')?)/g)) {
    for (const [, key] of call.matchAll(/'([\w-]+(?:\.[\w-]+)+)'/g)) keys.push(key)
  }
  return keys
}

test('every text written in the code is in both languages', () => {
  const missing = []
  let seen = 0
  for (const file of readdirSync(SRC, { recursive: true }).map(String)) {
    if (!/\.jsx?$/.test(file)) continue
    for (const key of writtenKeys(readFileSync(new URL(file.replaceAll('\\', '/'), SRC), 'utf8'))) {
      seen += 1
      for (const [lang, trees] of Object.entries(locales)) {
        if (!trees.some((tree) => has(tree, key))) missing.push(`${lang} ${key} (${file})`)
      }
    }
  }
  assert.ok(seen > 1000, `only ${seen} keys read`)
  assert.deepEqual([...new Set(missing)], [])
})
