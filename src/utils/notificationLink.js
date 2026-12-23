// A notification's link is a page's path inside the dashboard («/orders»). The dashboard is served
// under `/dashboard`, so opening that path as it stands left it for the storefront.

const APP_BASE = '/dashboard'

/**
 * @param {unknown} url
 * @returns {{ path: string } | { href: string } | null} `path` — a page here, as the router names it;
 *   `href` — another site; null — nothing to open
 */
export function notificationTarget(url) {
  const text = String(url ?? '').trim()
  if (!text) return null
  if (/^(https?:)?\/\//i.test(text)) return { href: text }
  // Any other scheme (`javascript:`, `taswouk:`) is not a page.
  if (/^[a-z][a-z\d+.-]*:/i.test(text)) return null
  const path = text.startsWith('/') ? text : `/${text}`
  if (path === APP_BASE) return { path: '/' }
  return { path: path.startsWith(`${APP_BASE}/`) ? path.slice(APP_BASE.length) : path }
}

/**
 * @param {unknown} url
 * @param {(path: string) => void} navigate — the router's
 */
export function openNotificationUrl(url, navigate) {
  const target = notificationTarget(url)
  if (!target) return
  if ('path' in target) navigate(target.path)
  else window.location.assign(target.href)
}
