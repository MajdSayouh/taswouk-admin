/**
 * Global auth state (Zustand + persist).
 *
 * Flow:
 * - `login` stores JWT from `authService` then loads `user` from GET /api/accounts/auth/me.
 * - `apiClient` request interceptor reads `token` for Bearer auth.
 * - `fetchProfile` refreshes `user` (e.g. after navigation with a valid session).
 * - `logout` clears the persisted session on this device; `signOut` (sessionService.js) also ends it
 *   on the server.
 *
 * Every tab shares the persisted copy. `persist` writes the whole state at once, so a tab reads what
 * the others saved (`syncAuthFromStorage`) before writing anything but a new session.
 */
import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { normalizeBearerToken, pickAccessToken, pickRefreshToken } from '../utils/authTokens.js'
import { userAfterProfileError } from '../utils/sessionRefresh.js'

export const AUTH_STORAGE_KEY = 'jomran-auth'

/**
 * @typedef {Object} UserProfile
 * @property {number} id
 * @property {string} role
 * @property {string | null} [email]
 * @property {string | null} [phone]
 * @property {string | null} [first_name]
 * @property {string | null} [last_name]
 * @property {string | null} [governorate]
 * @property {boolean} is_active
 * @property {boolean} is_verified
 * @property {string | null} [vehicle_type]
 * @property {string | null} [license_number]
 * @property {boolean} [is_available]
 */

export const useAuthStore = create(
  persist(
    (set, get) => ({
      token: null,
      /** Present when the API returns `refresh_token` (see TokenResponse on refresh). */
      refreshToken: null,
      /** From GET /api/accounts/auth/me; null until loaded or after logout. */
      user: /** @type {UserProfile | null} */ (null),
      /** The last GET /me failed (not persisted): pages that need the user offer a retry. */
      profileFailed: false,

      /**
       * @param {{ identifier?: string, email?: string, phone?: string, password: string }} credentials
       */
      login: async (credentials) => {
        const { loginRequest } = await import('../services/authService.js')
        const auth = await loginRequest(credentials)
        if (auth && typeof auth.success === 'boolean' && auth.success === false) {
          throw new Error(auth.message || 'Login failed')
        }
        const access = pickAccessToken(auth)
        if (!access) {
          throw new Error(
            auth.message ||
              'Login succeeded but no access token was found. Expected one of: access, access_token, token.',
          )
        }
        const nextRefresh = pickRefreshToken(auth)
        set({ token: access, refreshToken: nextRefresh, user: null, profileFailed: false })
        // On failure the session is still valid and the profile can be asked for again.
        await get().fetchProfile()
      },

      logout: () => {
        set({ token: null, refreshToken: null, user: null, profileFailed: false })
      },

      /** Refresh profile from API; a failure keeps the known user unless the session was refused. */
      fetchProfile: async () => {
        const { getProfile } = await import('../services/authService.js')
        // Every `set` saves the whole state, so none of them may run on tokens another tab replaced.
        syncAuthFromStorage()
        if (get().profileFailed) set({ profileFailed: false })
        let profile = null
        let failure = null
        try {
          profile = await getProfile()
        } catch (error) {
          failure = error
        }
        syncAuthFromStorage()
        // Signed out meanwhile, here or in another tab: nobody to show.
        if (!get().token) return null
        if (failure) set({ user: userAfterProfileError(get().user, failure), profileFailed: true })
        else if (JSON.stringify(profile) !== JSON.stringify(get().user)) set({ user: profile })
        return profile
      },

      /**
       * A refreshed session. Both tokens at once: another tab must never read a new access token
       * beside the refresh token it used up.
       * @param {{ token: string | null, refreshToken: string | null }} tokens
       */
      setTokens: ({ token, refreshToken }) =>
        set({ token: normalizeBearerToken(token), refreshToken: normalizeBearerToken(refreshToken) }),
    }),
    {
      name: AUTH_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        token: state.token,
        refreshToken: state.refreshToken,
        user: state.user,
      }),
    },
  ),
)

/** Takes over what another tab saved. Storage is synchronous, so the state is current on return. */
export function syncAuthFromStorage() {
  void useAuthStore.persist?.rehydrate()
}

/** Normalize API role strings (e.g. Admin, SUPER_ADMIN). */
function normalizeRole(role) {
  return String(role ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
}

/** Roles treated as dashboard admin (sidebar + seller tools). Extend if backend uses other slugs. */
const ADMIN_ROLE_SLUGS = new Set(['admin', 'super_admin', 'superadmin', 'administrator', 'staff'])

/** @param {string | undefined | null} role */
export function isAdminRole(role) {
  const r = normalizeRole(role)
  if (!r) return false
  if (ADMIN_ROLE_SLUGS.has(r)) return true
  // e.g. "store_admin", "system_admin"
  return r.endsWith('_admin')
}

/** @param {string | undefined | null} role */
export function isSellerRole(role) {
  return normalizeRole(role) === 'seller'
}
