// Signing out: on this device at once, and on the server as far as it answers.
import { deactivateDashboardFirebaseDevice } from '../firebase/dashboardMessaging.js'
import { syncAuthFromStorage, useAuthStore } from '../store/authStore.js'
import { logoutRequest } from './authService.js'

/** How long leaving may wait for the server to stop this browser's pushes. */
const DEVICE_WAIT_MS = 2000

/**
 * The device first, since that call needs the session, but never for long. Then the session goes from
 * this browser (every tab: app/sessionSync.js), and the server is told to forget its refresh token,
 * which would otherwise stay valid for a month.
 */
export async function signOut() {
  await Promise.race([
    deactivateDashboardFirebaseDevice(),
    new Promise((resolve) => setTimeout(resolve, DEVICE_WAIT_MS)),
  ])
  syncAuthFromStorage()
  const { refreshToken, logout } = useAuthStore.getState()
  logout()
  if (refreshToken) void logoutRequest(refreshToken).catch(() => undefined)
}
