// Each `?tab=` import is its own copy of the store, as each browser tab has; the storage is shared.
import assert from 'node:assert/strict'
import test from 'node:test'

const saved = new Map()
globalThis.localStorage = {
  getItem: (key) => saved.get(key) ?? null,
  setItem: (key, value) => saved.set(key, String(value)),
  removeItem: (key) => saved.delete(key),
}

const a = await import('../src/store/authStore.js?tab=a')
const b = await import('../src/store/authStore.js?tab=b')
const session = (store) => {
  const { token, refreshToken } = store.useAuthStore.getState()
  return [token, refreshToken]
}

test('a tab reads the tokens another tab refreshed before it saves anything', () => {
  a.useAuthStore.setState({ token: 'a1', refreshToken: 'r1', user: { id: 1, role: 'admin' } })
  b.syncAuthFromStorage()
  a.useAuthStore.getState().setTokens({ token: 'Bearer a2', refreshToken: 'r2' })
  assert.deepEqual(session(b), ['a1', 'r1'])
  b.syncAuthFromStorage()
  // At once: the caller reads the state on the next line.
  assert.deepEqual(session(b), ['a2', 'r2'])
  assert.equal(b.useAuthStore.getState().user.id, 1)
})

test('signing out in one tab reaches the other', () => {
  a.useAuthStore.getState().logout()
  b.syncAuthFromStorage()
  assert.deepEqual(session(b), [null, null])
  assert.equal(b.useAuthStore.getState().user, null)
})

test('a failed /me is not remembered over a reload', () => {
  a.useAuthStore.setState({ token: 'a1', profileFailed: true })
  assert.deepEqual(Object.keys(JSON.parse(saved.get(a.AUTH_STORAGE_KEY)).state).sort(), ['refreshToken', 'token', 'user'])
})
