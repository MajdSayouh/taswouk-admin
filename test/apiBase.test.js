import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { apiBaseFromEnv } from '../src/utils/apiBase.js'

test('no configured server means the dashboard\'s own origin', () => {
  assert.equal(apiBaseFromEnv(undefined), '')
  assert.equal(apiBaseFromEnv('  '), '')
  assert.equal(apiBaseFromEnv(' https://api.example.com// '), 'https://api.example.com')
})

test('neither the code nor a copied .env.example sends a build to the test server', () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
  assert.doesNotMatch(read('.env.example'), /^\s*VITE_API_BASE_URL=/m)
  for (const path of ['src/services/apiClient.js', 'src/utils/mediaUrl.js', 'src/utils/apiBase.js']) {
    assert.doesNotMatch(read(path), /['"`]https:\/\/test\.taswouk\.com/, path)
  }
})
