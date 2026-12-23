// One session shared by every tab. The backend deletes a refresh token once it is used, so two tabs
// refreshing with the same one signed the user out: here one tab refreshes at a time (Web Locks), each
// first reads what the others saved, and only a real refusal ends the session.

/** @typedef {{ token: string | null, refreshToken: string | null }} SessionTokens */

export const REFRESH_LOCK = 'taswouk-session-refresh'

/** The server refused the session itself. Anything else (no answer, 429, 5xx) may work next time. */
export function isSessionRefused(error) {
  const status = error?.status ?? error?.response?.status
  return status === 401 || status === 403
}

/**
 * Runs one task at a time over every tab of this browser; where Web Locks are missing (an old
 * browser, or plain http) it just runs.
 * @template T
 * @param {() => Promise<T>} task
 * @param {{ request: Function } | undefined} [locks]
 * @returns {Promise<T>}
 */
export function withRefreshLock(task, locks = globalThis.navigator?.locks) {
  return typeof locks?.request === 'function' ? locks.request(REFRESH_LOCK, task) : task()
}

/**
 * @param {{
 *   failedToken: string | null,
 *   readSession: () => SessionTokens,
 *   requestRefresh: (refreshToken: string) => Promise<SessionTokens>,
 *   saveSession: (tokens: SessionTokens) => void,
 *   endSession: () => void,
 *   revoke?: (refreshToken: string) => void,
 *   lock?: typeof withRefreshLock,
 * }} deps — `readSession` returns the newest tokens saved by any tab; `failedToken` is the access
 *   token the server just refused; `revoke` ends a refresh token nobody will use
 * @returns {Promise<string>} the access token to retry with
 */
export function refreshSession({
  failedToken,
  readSession,
  requestRefresh,
  saveSession,
  endSession,
  revoke,
  lock = withRefreshLock,
}) {
  return lock(async () => {
    const before = readSession()
    // Another tab (or an earlier request of this one) already did it.
    if (before.token && before.token !== failedToken) return before.token
    if (!before.refreshToken) throw new Error('No refresh token available')

    let fresh
    try {
      fresh = await requestRefresh(before.refreshToken)
    } catch (error) {
      if (isSessionRefused(error)) {
        const now = readSession()
        // Without locks another tab may have used the same token first: its new one is good.
        if (now.token && now.refreshToken && now.refreshToken !== before.refreshToken) return now.token
        // Only the session that was refused, never one signed in meanwhile.
        if (now.refreshToken === before.refreshToken) endSession()
      }
      throw error
    }
    if (!fresh.token) throw new Error('No access token in refresh response')

    // Do not bring back a session the user signed out of while this was pending.
    if (readSession().refreshToken !== before.refreshToken) {
      if (fresh.refreshToken) revoke?.(fresh.refreshToken)
      throw new Error('Session changed while token refresh was pending')
    }
    saveSession({ token: fresh.token, refreshToken: fresh.refreshToken ?? before.refreshToken })
    return fresh.token
  })
}

/**
 * What happened to the signed-in user, for whoever keeps data of theirs.
 * @param {{ token?: string | null, user?: { id?: unknown } | null }} prev
 * @param {{ token?: string | null, user?: { id?: unknown } | null }} next
 * @returns {'signedOut' | 'switched' | null}
 */
export function sessionChange(prev, next) {
  if (prev?.token && !next?.token) return 'signedOut'
  const before = prev?.user?.id
  const after = next?.user?.id
  return before != null && after != null && String(before) !== String(after) ? 'switched' : null
}

/**
 * The user to show after GET /me failed: the one already known, unless the server refused the session.
 * A timeout must not turn an admin into nobody.
 * @template U
 * @param {U | null} user
 * @param {unknown} error
 * @returns {U | null}
 */
export function userAfterProfileError(user, error) {
  return isSessionRefused(error) ? null : user
}
