/**
 * Merchants registry («التجار») — pure helpers shared by the service, the view model and the page.
 * The data lives in mj-demo; Taswouk's backend proxies it under /api/merchants/.
 */

export const MERCHANT_STATUSES = ['prospect', 'contacted', 'awaiting_docs', 'joined', 'rejected', 'paused']
export const MERCHANT_STORE_TYPES = ['local', 'restaurant', 'pharmacy', 'market']
export const MERCHANT_PAYMENT_METHODS = ['cash', 'bank', 'sham_cash', 'transfer', 'other']
export const MERCHANT_DOCUMENT_KINDS = ['commercial_register', 'id_card', 'contract', 'license', 'shop_photo', 'other']

export const MERCHANT_PAGE_SIZE = 25
export const MERCHANT_MAX_PAGE_SIZE = 100

/** Every field the create/edit form sends (the API ignores unknown ones). */
export const MERCHANT_WRITABLE_FIELDS = [
  'merchant_name',
  'shop_name',
  'phone',
  'phone2',
  'city',
  'area',
  'address',
  'store_type',
  'category',
  'description',
  'status',
  'responsible',
  'last_contact_date',
  'notes',
  'commission_percent',
  'payment_method',
  'payment_details',
  'commercial_register',
  'taswouk_store_id',
]

/**
 * GET /api/merchants/ query params: blank filters are left out, the page is 1-based and the
 * page size stays within the API's 1..100.
 * @param {{ q?: string, status?: string, store_type?: string, city?: string, responsible?: string, page?: number, page_size?: number }} filters
 */
export function buildMerchantListParams(filters = {}) {
  const params = {}
  for (const key of ['q', 'status', 'store_type', 'city', 'responsible']) {
    const value = filters[key] == null ? '' : String(filters[key]).trim()
    if (value) params[key] = value
  }
  const page = Math.trunc(Number(filters.page))
  params.page = Number.isFinite(page) && page >= 1 ? page : 1
  const size = Math.trunc(Number(filters.page_size))
  params.page_size = Number.isFinite(size) && size >= 1 ? Math.min(size, MERCHANT_MAX_PAGE_SIZE) : MERCHANT_PAGE_SIZE
  return params
}

/**
 * 400 `invalid` → antd `form.setFields` entries for the fields the form has; the rest
 * (e.g. `__all__`) come back as plain messages to show in a toast.
 * @param {Record<string, string[] | string> | null | undefined} fields
 * @param {string[]} [formFields]
 * @returns {{ fieldErrors: { name: string, errors: string[] }[], otherMessages: string[] }}
 */
export function mapMerchantFieldErrors(fields, formFields = MERCHANT_WRITABLE_FIELDS) {
  const fieldErrors = []
  const otherMessages = []
  if (!fields || typeof fields !== 'object') return { fieldErrors, otherMessages }
  const known = new Set(formFields)
  for (const [name, raw] of Object.entries(fields)) {
    const errors = (Array.isArray(raw) ? raw : [raw]).filter((m) => m != null && m !== '').map(String)
    if (errors.length === 0) continue
    if (known.has(name)) fieldErrors.push({ name, errors })
    else otherMessages.push(...errors)
  }
  return { fieldErrors, otherMessages }
}

/**
 * Which kind of failure an API error is, for the page to choose how to show it.
 * @param {{ status?: number, data?: any } | null | undefined} error
 * @returns {'not_configured' | 'upstream' | 'duplicate_phone' | 'invalid' | 'other' | null}
 */
export function merchantErrorKind(error) {
  if (!error) return null
  const code = error?.data?.code
  if (code === 'not_configured') return 'not_configured'
  if (error.status === 502 || error.status === 503 || code === 'upstream_unavailable' || code === 'upstream_auth') {
    return 'upstream'
  }
  if (code === 'duplicate_phone') return 'duplicate_phone'
  if (code === 'invalid') return 'invalid'
  return 'other'
}

/**
 * The message to show: mj-demo answers carry `error`, the proxy's own add `detail`.
 * @param {any} error
 * @param {string} [fallback]
 */
export function merchantErrorMessage(error, fallback = '') {
  const data = error?.data
  if (data && typeof data === 'object') {
    if (typeof data.error === 'string' && data.error) return data.error
    if (typeof data.detail === 'string' && data.detail) return data.detail
  }
  const msg = typeof error?.message === 'string' ? error.message : ''
  if (msg && msg !== 'Request failed') return msg
  return fallback || msg
}

/**
 * Form values → request body: blanks become "" (or null for the nullable fields), the date a
 * `YYYY-MM-DD` string, the commission a 2-decimal string.
 * @param {Record<string, any>} values
 */
export function toMerchantPayload(values = {}) {
  const body = {}
  for (const key of MERCHANT_WRITABLE_FIELDS) {
    if (!(key in values)) continue
    const v = values[key]
    if (key === 'last_contact_date') {
      body[key] = toIsoDate(v)
    } else if (key === 'commission_percent') {
      body[key] = v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v).toFixed(2)
    } else if (key === 'taswouk_store_id') {
      const n = Number(v)
      body[key] = v === '' || v == null || !Number.isFinite(n) ? null : Math.trunc(n)
    } else {
      body[key] = v == null ? '' : typeof v === 'string' ? v.trim() : v
    }
  }
  return body
}

/** A dayjs/Date/string → `YYYY-MM-DD`, or null. */
export function toIsoDate(value) {
  if (value == null || value === '') return null
  if (typeof value?.format === 'function') return value.format('YYYY-MM-DD')
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const p = (n) => String(n).padStart(2, '0')
    return `${value.getFullYear()}-${p(value.getMonth() + 1)}-${p(value.getDate())}`
  }
  const s = String(value)
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null
}

/**
 * `[{value, label}]` → `{value: label}`; tolerant of a missing meta.
 * @param {{ value: string, label: string }[] | null | undefined} options
 */
export function choiceLabelMap(options) {
  const map = {}
  if (Array.isArray(options)) {
    for (const o of options) {
      if (o && o.value != null) map[String(o.value)] = o.label ?? String(o.value)
    }
  }
  return map
}

/** Human file size (Arabic-neutral units). */
export function formatFileSize(bytes) {
  const n = Number(bytes)
  if (!Number.isFinite(n) || n < 0) return '—'
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * Whether a picked file may be uploaded, against meta's limits.
 * @param {{ name?: string, size?: number }} file
 * @param {{ max_upload_bytes?: number, allowed_extensions?: string[] } | null | undefined} meta
 * @returns {null | 'too_large' | 'bad_extension'}
 */
export function checkMerchantUpload(file, meta) {
  const max = Number(meta?.max_upload_bytes) || 10 * 1024 * 1024
  if (Number(file?.size) > max) return 'too_large'
  const allowed = Array.isArray(meta?.allowed_extensions) ? meta.allowed_extensions : []
  if (allowed.length) {
    const name = String(file?.name ?? '')
    const dot = name.lastIndexOf('.')
    const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : ''
    if (!allowed.map((e) => String(e).toLowerCase().replace(/^\./, '')).includes(ext)) return 'bad_extension'
  }
  return null
}

/**
 * `Content-Disposition: attachment; filename*=UTF-8''…` (or plain `filename="…"`) → the name.
 * @param {string | null | undefined} header
 */
export function filenameFromDisposition(header) {
  const h = String(header ?? '')
  const star = h.match(/filename\*\s*=\s*(?:UTF-8|utf-8)?''([^;]+)/)
  if (star) {
    try {
      return decodeURIComponent(star[1].trim().replace(/^"|"$/g, ''))
    } catch {
      /* fall through to the plain form */
    }
  }
  const plain = h.match(/filename\s*=\s*"?([^";]+)"?/i)
  return plain ? plain[1].trim() : null
}
