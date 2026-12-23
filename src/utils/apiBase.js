// Where the API is. Unset means the dashboard's own origin: the backend's nginx serves `/dashboard/`,
// `/api/` and `/media/` on one host, and in development Vite proxies both. Never a named server, so a
// build made without `.env` cannot end up working on the test server's data.

/** @param {unknown} value — VITE_API_BASE_URL @returns {string} no trailing slash; '' = same origin */
export function apiBaseFromEnv(value) {
  return String(value ?? '')
    .trim()
    .replace(/\/+$/, '')
}
