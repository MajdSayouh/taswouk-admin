// One session over several tabs: a refresh token works once, so only one tab may spend it, and only a
// real refusal may sign the user out.
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  isSessionRefused,
  refreshSession,
  sessionChange,
  userAfterProfileError,
  withRefreshLock,
} from '../src/utils/sessionRefresh.js'

/** A server whose refresh tokens work once, and the storage the tabs share. */
function shared() {
  const box = {
    session: { token: 'a1', refreshToken: 'r1' },
    valid: new Set(['r1']),
    requests: [],
    revoked: [],
    ended: 0,
  }
  let n = 1
  box.tab = (extra = {}) => (failedToken = 'a1') =>
    refreshSession({
      failedToken,
      readSession: () => box.session,
      requestRefresh: async (refreshToken) => {
        box.requests.push(refreshToken)
        await null
        if (!box.valid.delete(refreshToken)) throw Object.assign(new Error('refused'), { status: 401 })
        n += 1
        box.valid.add(`r${n}`)
        return { token: `a${n}`, refreshToken: `r${n}` }
      },
      saveSession: (tokens) => (box.session = tokens),
      endSession: () => {
        box.ended += 1
        box.session = { token: null, refreshToken: null }
      },
      revoke: (refreshToken) => box.revoked.push(refreshToken),
      ...extra,
    })
  return box
}

/** navigator.locks over all tabs: one holder at a time. */
function fakeLocks() {
  let last = Promise.resolve()
  return {
    request: (_name, task) => {
      const run = last.then(task)
      last = run.catch(() => {})
      return run
    },
  }
}

test('two tabs whose token expired together: one refresh, both go on with the new token', async () => {
  const box = shared()
  const locks = fakeLocks()
  const lock = (task) => withRefreshLock(task, locks)
  assert.deepEqual(await Promise.all([box.tab({ lock })(), box.tab({ lock })()]), ['a2', 'a2'])
  assert.deepEqual(box.requests, ['r1'])
  assert.deepEqual(box.session, { token: 'a2', refreshToken: 'r2' })
  assert.equal(box.ended, 0)
})

test('without Web Locks the tab that lost the race takes the other one\'s token', async () => {
  const box = shared()
  const lock = (task) => withRefreshLock(task, null)
  assert.deepEqual(await Promise.all([box.tab({ lock })(), box.tab({ lock })()]), ['a2', 'a2'])
  assert.deepEqual(box.requests, ['r1', 'r1'])
  assert.equal(box.ended, 0)
})

test('a tab that slept through a refresh uses the saved token without asking', async () => {
  const box = shared()
  box.session = { token: 'a9', refreshToken: 'r9' }
  assert.equal(await box.tab()('a1'), 'a9')
  assert.deepEqual(box.requests, [])
})

test('only a refusal ends the session', async () => {
  for (const status of [undefined, 408, 429, 500, 502, 503]) {
    const box = shared()
    const requestRefresh = async () => {
      throw Object.assign(new Error('no answer'), { status })
    }
    await assert.rejects(box.tab({ requestRefresh })())
    assert.equal(box.ended, 0, String(status))
    assert.deepEqual(box.session, { token: 'a1', refreshToken: 'r1' })
  }
  for (const status of [401, 403]) {
    const box = shared()
    const requestRefresh = async () => {
      throw Object.assign(new Error('refused'), { response: { status } })
    }
    await assert.rejects(box.tab({ requestRefresh })())
    assert.equal(box.ended, 1, String(status))
  }
})

test('a refresh that lands after a sign-out does not sign the user back in', async () => {
  const box = shared()
  const pending = box.tab()()
  box.session = { token: null, refreshToken: null }
  await assert.rejects(pending, /Session changed/)
  assert.deepEqual(box.session, { token: null, refreshToken: null })
  assert.deepEqual(box.revoked, ['r2'])
})

test('a refusal of the old session leaves one signed in meanwhile alone', async () => {
  const box = shared()
  box.valid.clear()
  const pending = box.tab()()
  box.session = { token: 'b1', refreshToken: 's1' }
  assert.equal(await pending, 'b1')
  assert.equal(box.ended, 0)
})

test('the answer without a new refresh token keeps the one there is', async () => {
  const box = shared()
  await box.tab({ requestRefresh: async () => ({ token: 'a2', refreshToken: null }) })()
  assert.deepEqual(box.session, { token: 'a2', refreshToken: 'r1' })
})

test('what happened to the signed-in user', () => {
  const user = (id) => ({ token: 't', user: { id } })
  assert.equal(sessionChange(user(1), { token: null, user: null }), 'signedOut')
  assert.equal(sessionChange(user(1), user(2)), 'switched')
  assert.equal(sessionChange(user(1), user('1')), null)
  assert.equal(sessionChange({ token: null, user: null }, user(1)), null)
})

test('a failed /me keeps the known user unless the session was refused', () => {
  const user = { id: 1, role: 'admin' }
  assert.equal(userAfterProfileError(user, { status: 503 }), user)
  assert.equal(userAfterProfileError(user, new Error('timeout')), user)
  assert.equal(userAfterProfileError(user, { status: 401 }), null)
  assert.equal(isSessionRefused(null), false)
})
