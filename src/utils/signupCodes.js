/**
 * «لم يصلهم رمز التحقق» — signups that never finished their SMS code. Pure helpers behind the page;
 * the filters live in the URL. Backend: accounts/signup_codes.py
 */

/** not_delivered first: it is what the page opens on. */
export const SIGNUP_STATUSES = ['not_delivered', 'waiting', 'delivered', 'unknown']
export const ALL_STATUSES = 'all'
export const SIGNUP_PAGE_SIZE = 20

/** @param {URLSearchParams} params */
export function readSignupFilters(params) {
  const status = params.get('status') ?? ''
  const page = Number(params.get('page'))
  return {
    status: status === ALL_STATUSES || SIGNUP_STATUSES.includes(status) ? status : SIGNUP_STATUSES[0],
    search: (params.get('q') ?? '').slice(0, 100),
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  }
}

/** Defaults are left out, so the bare page URL stays bare. */
export function writeSignupFilters(filters) {
  const out = new URLSearchParams()
  if (filters.status !== SIGNUP_STATUSES[0]) out.set('status', filters.status)
  if (filters.search.trim()) out.set('q', filters.search)
  if (filters.page !== 1) out.set('page', String(filters.page))
  return out
}

/** GET /api/accounts/admin/signup-codes params. */
export function signupCodesParams(filters) {
  return {
    ...(filters.status === ALL_STATUSES ? {} : { status: filters.status }),
    search: filters.search.trim(),
    page: filters.page,
    page_size: SIGNUP_PAGE_SIZE,
  }
}

/** @param {any} raw */
export function mapSignupCodes(raw) {
  const counts = Object.fromEntries(SIGNUP_STATUSES.map((s) => [s, Number(raw?.counts?.[s] ?? 0)]))
  return {
    total: Number(raw?.total ?? 0),
    counts: { ...counts, [ALL_STATUSES]: Object.values(counts).reduce((a, b) => a + b, 0) },
    items: (Array.isArray(raw?.items) ? raw.items : []).map((r) => ({
      userId: r.user_id ?? null,
      name: String(r.name ?? '').trim(),
      phone: String(r.phone ?? ''),
      role: String(r.role ?? ''),
      governorate: r.governorate ?? '',
      status: SIGNUP_STATUSES.includes(r.status) ? r.status : 'unknown',
      codesSent: Number(r.codes_sent ?? 0),
      codesDelivered: Number(r.codes_delivered ?? 0),
      sendsRefused: Number(r.sends_refused ?? 0),
      lastAttemptAt: r.last_attempt_at ?? null,
    })),
  }
}
