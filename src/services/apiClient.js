/**
 * Central HTTP layer for the Jomran admin dashboard.
 *
 * API flow (MVVM):
 * 1. View calls a hook (ViewModel) which invokes a Service function.
 * 2. Service uses `apiClient` — it never talks to React or Zustand directly.
 * 3. Request interceptor: reads the latest Bearer token from `authStore` and
 *    attaches `Authorization` so JWT-protected routes work automatically.
 *    Use `skipAuthHeader: true` for login/refresh (no access token yet).
 * 4. Response interceptor: on 401, if a `refreshToken` exists, tries
 *    `POST /api/accounts/auth/refresh-token` once, updates tokens, retries the request.
 *    The session ends only when that refresh is refused (utils/sessionRefresh.js).
 *    Otherwise normalizes failures into `ApiError`; 401 with an access token clears session.
 *
 * @see https://test.taswouk.com/api/docs
 */
import axios from 'axios'
import { message } from 'antd'
import i18n from '../i18n/i18n.js'
import { syncAuthFromStorage, useAuthStore } from '../store/authStore.js'
import { apiBaseFromEnv } from '../utils/apiBase.js'
import { normalizeBearerToken, pickAccessToken, pickRefreshToken } from '../utils/authTokens.js'
import { isSessionRefused, refreshSession } from '../utils/sessionRefresh.js'
import {
  getProductWriteRequestPath,
  isProductWriteRequest,
  logStrippedProductWriteFields,
  parseRequestDataAsObject,
  sanitizeProductWritePayload,
} from '../utils/productWritePayload.js'

export class ApiError extends Error {
  constructor(messageText, { status, code, data } = {}) {
    super(messageText)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.data = data
  }
}

function resolveBaseURL() {
  // Dev: same-origin `/api/*` so Vite can proxy and avoid browser CORS to the real API host.
  const useDevProxy =
    import.meta.env.DEV &&
    String(import.meta.env.VITE_USE_DEV_PROXY ?? 'true').toLowerCase() !== 'false'
  if (useDevProxy) {
    return ''
  }
  return apiBaseFromEnv(import.meta.env.VITE_API_BASE_URL)
}

/** Common-namespace text in the current language. */
function text(key) {
  return i18n.t(key, { ns: 'common' })
}

/** Aborted/cancelled requests (e.g. React Query on route change) have no `response` — not offline. */
function isAbortedOrCancelledRequest(error) {
  if (!error) return false
  if (error.code === 'ERR_CANCELED') return true
  if (error.name === 'CanceledError' || error.name === 'AbortError') return true
  if (typeof axios.isCancel === 'function' && axios.isCancel(error)) return true
  const signal = error.config?.signal
  if (signal?.aborted) return true
  const msg = String(error.message || '').toLowerCase()
  return msg === 'canceled' || msg === 'cancelled' || msg.includes('aborted')
}

function extractErrorMessage(payload) {
  if (payload == null) return 'Request failed'
  if (typeof payload === 'string') {
    if (payload.trimStart().startsWith('<!')) return 'Not found or invalid endpoint'
    return payload.length > 240 ? `${payload.slice(0, 240)}…` : payload
  }
  if (typeof payload.detail === 'string') return payload.detail
  if (Array.isArray(payload.detail)) {
    return payload.detail.map((d) => (typeof d === 'string' ? d : d?.msg ?? JSON.stringify(d))).join('; ')
  }
  if (payload.message) return String(payload.message)
  return 'Request failed'
}

// Do not set a global `Content-Type: application/json`. Axios adds it only when the body is a
// plain object (POST/PATCH/PUT). Forcing JSON on every method breaks DELETE (no body) and can
// yield 400 from strict APIs when `Content-Type: application/json` is sent with an empty body.
export const apiClient = axios.create({
  baseURL: resolveBaseURL(),
  timeout: 30_000,
})

/**
 * One refresh shared by every concurrent 401 of this tab; `refreshSession` keeps the other tabs in
 * step. Refresh tokens rotate, so sending the same one twice would end the session.
 * @type {Promise<string> | null}
 */
let refreshSessionPromise = null

/** The newest tokens, whichever tab saved them. */
function readSession() {
  syncAuthFromStorage()
  const { token, refreshToken } = useAuthStore.getState()
  return { token: normalizeBearerToken(token), refreshToken: normalizeBearerToken(refreshToken) }
}

/** @param {string | null} failedToken — the access token the server just refused */
function refreshAccessToken(failedToken) {
  refreshSessionPromise ??= refreshSession({
    failedToken,
    readSession,
    requestRefresh: async (refreshToken) => {
      const { refreshTokenRequest } = await import('./authService.js')
      const data = await refreshTokenRequest(refreshToken)
      return { token: pickAccessToken(data), refreshToken: pickRefreshToken(data) }
    },
    saveSession: (tokens) => useAuthStore.getState().setTokens(tokens),
    endSession: () => {
      useAuthStore.getState().logout()
      message.warning(text('session.expired'))
    },
    revoke: (refreshToken) => {
      void import('./authService.js')
        .then(({ logoutRequest }) => logoutRequest(refreshToken))
        .catch(() => undefined)
    },
  }).finally(() => {
    refreshSessionPromise = null
  })
  return refreshSessionPromise
}

/** The access token a request went out with. */
function sentAccessToken(config) {
  const header = config.headers?.Authorization
  return header ? String(header).split(' ').pop() : null
}

apiClient.interceptors.request.use(
  (config) => {
    if (!config.skipAuthHeader) {
      const raw = useAuthStore.getState().token
      const token = normalizeBearerToken(raw)
      if (token) {
        const scheme = String(import.meta.env.VITE_AUTH_SCHEME || 'Bearer').trim() || 'Bearer'
        config.headers.Authorization = `${scheme} ${token}`
      }
    }

    const method = String(config.method || 'get')
    const path = getProductWriteRequestPath(config)
    const parsed = parseRequestDataAsObject(config.data)
    if (isProductWriteRequest(path, method) && parsed != null) {
      logStrippedProductWriteFields(parsed)
      config.data = sanitizeProductWritePayload(parsed)
    }

    return config
  },
  (error) => Promise.reject(error),
)

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error.response?.status
    const payload = error.response?.data
    const cfg = error.config || {}
    const url = String(cfg.url || '')

    const isAuthLogin =
      url.includes('/api/accounts/auth/login') || url.includes('/api/accounts/login')
    const isAuthRefresh =
      url.includes('/api/accounts/auth/refresh-token') ||
      url.includes('/api/accounts/refresh-token')

    // Note: do not gate refresh on skipAuthLogout — silent routes (e.g. image blobs) still need token refresh.
    if (status === 401 && !cfg._retryRefresh && !isAuthLogin && !isAuthRefresh) {
      const refreshToken = useAuthStore.getState().refreshToken
      if (refreshToken) {
        cfg._retryRefresh = true
        try {
          const access = await refreshAccessToken(sentAccessToken(cfg))
          cfg.headers = cfg.headers || {}
          const scheme = String(import.meta.env.VITE_AUTH_SCHEME || 'Bearer').trim() || 'Bearer'
          cfg.headers.Authorization = `${scheme} ${access}`
          return apiClient(cfg)
        } catch (refreshErr) {
          const rp = refreshErr?.response?.data ?? refreshErr?.data
          const rs = refreshErr?.response?.status ?? refreshErr?.status
          if (refreshErr instanceof ApiError && !isSessionRefused(refreshErr)) {
            // The refresh did not get through: the session stands, and this is not a 401 — a caller
            // that takes one for «signed out» must not see it.
            const unreachable = text(rs ? 'session.serverError' : 'session.networkError')
            // One toast, however many requests were waiting for the same refresh.
            if (!cfg.skipGlobalErrorMessage) message.error({ content: unreachable, key: 'session-refresh' })
            return Promise.reject(new ApiError(unreachable, { status: rs, data: rp }))
          }
          return Promise.reject(
            new ApiError(extractErrorMessage(rp ?? payload), {
              status: rs ?? status,
              data: rp ?? payload,
            }),
          )
        }
      }
    }

    if (isAbortedOrCancelledRequest(error)) {
      return Promise.reject(error)
    }

    const hadToken = Boolean(useAuthStore.getState().token)
    // Do not force a full logout for a 401 that happens *after* a successful token refresh
    // (cfg._retryRefresh): the refresh proved the session is still valid, so a retried request
    // failing again is almost always endpoint-specific (e.g. a role/permission check the backend
    // reports as 401 instead of 403), not an expired session. Logging out here was wiping active
    // sessions mid-use whenever any single endpoint returned such a 401 shortly after a routine
    // token refresh. A genuinely dead session is still caught: refreshAccessToken() itself logs
    // out when the refresh call fails, and a request with no refresh token at all falls through
    // to this branch on its first (non-retried) 401.
    if (status === 401 && hadToken && !cfg.skipAuthLogout && !cfg._retryRefresh) {
      useAuthStore.getState().logout()
      message.warning(text('session.expired'))
    } else if (!cfg.skipGlobalErrorMessage && !error.response) {
      message.error(text('session.networkError'))
    } else if (!cfg.skipGlobalErrorMessage && status >= 500) {
      message.error(text('session.serverError'))
    }

    const apiError = new ApiError(extractErrorMessage(payload), {
      status,
      data: payload,
    })
    return Promise.reject(apiError)
  },
)
