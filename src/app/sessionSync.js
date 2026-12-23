// The session over every tab of this browser: a sign-in, sign-out or refreshed token in one reaches
// the others, and nothing loaded for one person is left for the next.
import { queryClient } from '../query/queryClient.js'
import { AUTH_STORAGE_KEY, syncAuthFromStorage, useAuthStore } from '../store/authStore.js'
import { forgetDashboardMessages } from '../firebase/dashboardMessaging.js'
import { sessionChange } from '../utils/sessionRefresh.js'

let started = false

export function startSessionSync() {
  if (started) return
  started = true

  // Fires only in the tabs that did not make the change. A null key is localStorage.clear().
  window.addEventListener('storage', (event) => {
    if (event.key !== AUTH_STORAGE_KEY && event.key !== null) return
    if (event.newValue) syncAuthFromStorage()
    else useAuthStore.getState().logout()
  })

  useAuthStore.subscribe((next, prev) => {
    const change = sessionChange(prev, next)
    if (!change) return
    forgetDashboardMessages()
    if (change === 'signedOut') queryClient.clear()
    // Pages still open are loaded again as the new user.
    else void queryClient.resetQueries()
  })
}
