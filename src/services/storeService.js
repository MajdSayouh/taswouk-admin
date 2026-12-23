/**
 * Stores API — list, create, update, delete, toggle active, brand flag.
 * @see https://v2.taswouk.com/api/docs#/Stores%20Admin
 */
import { apiClient } from './apiClient.js'
import { exportPriceSheet, importPriceSheet } from './priceSheetService.js'
import { buildCurrencyConversionPayload, normalizeCurrencyConversion } from '../utils/storeCurrency.js'
import {
  STORE_PRICING_TIMEOUT_MS,
  buildPriceChangePayload,
  buildStoreOfferPayload,
  normalizeAdjustments,
  normalizePriceChangeResult,
  normalizeStoreOfferResult,
  normalizeUndoResult,
} from '../utils/storePricing.js'

function isFileLike(value) {
  return (
    value != null &&
    typeof value === 'object' &&
    ((typeof File !== 'undefined' && value instanceof File) ||
      (typeof Blob !== 'undefined' && value instanceof Blob))
  )
}

function toMultipart(payload) {
  const fd = new FormData()
  for (const [key, value] of Object.entries(payload || {})) {
    if (value === undefined || value === null) continue
    if (isFileLike(value)) {
      fd.append(key, value)
      continue
    }
    fd.append(key, String(value))
  }
  return fd
}

function multipartConfig() {
  return {
    transformRequest: [
      (body, headers) => {
        if (body instanceof FormData) {
          delete headers['Content-Type']
        }
        return body
      },
    ],
  }
}

function shouldUseMultipart(payload) {
  return isFileLike(payload?.logo)
}

/**
 * GET /api/stores/
 * @returns {Promise<unknown[]>}
 */
export async function listStores(options = {}) {
  const { data } = await apiClient.get('/api/stores/', { signal: options.signal })
  return data
}

/**
 * GET /api/stores/public
 * @returns {Promise<unknown[]>}
 */
export async function listPublicStores() {
  const { data } = await apiClient.get('/api/stores/public')
  return data
}

/**
 * GET /api/stores/{store_id}
 * @param {number | string} storeId
 */
export async function getStore(storeId) {
  const { data } = await apiClient.get(`/api/stores/${storeId}`)
  return data
}

/**
 * POST /api/stores/admin/create-with-logo — multipart/form-data (admin JWT).
 * Fields: seller_id, name, description?, phone?, address?, latitude?, longitude?, exchange_rate?, contract_percent?, is_active?, logo? (binary).
 *
 * `price_match` goes out as the string "true"/"false" like every other form field; the
 * backend's `Form[StoreCreateByAdminSchema]` parses those into a bool (as it does `is_active`).
 *
 * `is_active` is sent explicitly (default `true` from the create form) — without it, a store
 * created here stayed invisible on GET /api/stores/public until someone separately called
 * toggleStoreActive, which was easy to forget and the actual cause of "I created a store but it
 * doesn't show on the site" reports.
 *
 * @param {{
 *   seller_id: number
 *   name: string
 *   description?: string | null
 *   phone?: string | null
 *   service_phone?: string | null
 *   address?: string | null
 *   latitude?: number | null
 *   longitude?: number | null
 *   exchange_rate?: number | null
 *   contract_percent?: number | null
 *   fee_mode?: 'customer' | 'merchant' | null
 *   currency?: 'USD' | 'SYP' | null
 *   store_type?: 'syrian' | 'global' | 'restaurant' | 'pharmacy' | 'mall' | null
 *   start_working_at?: string | null
 *   end_working_at?: string | null
 *   preparation_time?: number | null
 *   preparation_time_max?: number | null
 *   minimum_order?: number | null
 *   contact_email?: string | null
 *   price_match?: boolean | null
 *   is_active?: boolean
 *   logo?: File | Blob | null
 * }} payload
 */
export async function adminCreateStore(payload) {
  const body = toMultipart({
    seller_id: payload.seller_id,
    name: payload.name,
    description: payload.description,
    phone: payload.phone,
    service_phone: payload.service_phone,
    address: payload.address,
    governorate: payload.governorate,
    latitude: payload.latitude,
    longitude: payload.longitude,
    currency: payload.currency,
    exchange_rate: payload.exchange_rate,
    contract_percent: payload.contract_percent,
    fee_mode: payload.fee_mode,
    store_type: payload.store_type,
    start_working_at: payload.start_working_at,
    end_working_at: payload.end_working_at,
    preparation_time: payload.preparation_time,
    preparation_time_max: payload.preparation_time_max,
    minimum_order: payload.minimum_order,
    contact_email: payload.contact_email,
    price_match: payload.price_match,
    is_active: payload.is_active,
    logo: payload.logo,
  })
  const { data } = await apiClient.post('/api/stores/admin/create-with-logo', body, multipartConfig())
  return data
}

/**
 * POST /api/stores/my/create — StoreCreateBySellerSchema (seller JWT; `name` required).
 * @param {{
 *   name: string
 *   description?: string | null
 *   phone?: string | null
 *   service_phone?: string | null
 *   address?: string | null
 *   latitude?: number | null
 *   longitude?: number | null
 *   exchange_rate?: number | null
 *   store_type?: 'syrian' | 'global' | 'restaurant' | 'pharmacy' | 'mall' | null
 *   minimum_order?: number | null
 *   contact_email?: string | null
 *   price_match?: boolean | null
 *   is_active?: boolean
 *   logo?: File | Blob | null
 * }} payload
 */
export async function sellerCreateStore(payload) {
  // `/my/create` takes a JSON body only; a form with a logo has its own
  // endpoint, which parses the same schema from the multipart fields.
  if (shouldUseMultipart(payload)) {
    const { data } = await apiClient.post(
      '/api/stores/my/create-with-logo',
      toMultipart(payload),
      multipartConfig(),
    )
    return data
  }
  const { data } = await apiClient.post('/api/stores/my/create', payload)
  return data
}

/**
 * PUT /api/stores/{store_id} — JSON only (`StoreUpdateSchema` has no file or exchange-rate fields).
 * Do not send `logo` here; use {@link patchStoreLogo} after updating fields. Nor a new `currency`: it
 * is refused while the store has products (their prices would stay as they were); use
 * {@link convertStoreCurrency}. Texts are cleared with "" (null = not sent).
 * @param {number | string} storeId
 * @param {{
 *   name?: string | null
 *   phone?: string | null
 *   service_phone?: string | null
 *   address?: string | null
 *   description?: string | null
 *   latitude?: number | null
 *   longitude?: number | null
 *   start_working_at?: string | null
 *   end_working_at?: string | null
 *   preparation_time?: number | null
 *   preparation_time_max?: number | null
 *   minimum_order?: number | null
 *   contact_email?: string | null
 *   price_match?: boolean | null
 * }} payload
 */
export async function updateStore(storeId, payload) {
  const clean = { ...(payload || {}) }
  delete clean.logo
  // Per-store exchange rates have a dedicated admin endpoint. Sending this field to the general
  // update endpoint is silently ignored by the API.
  delete clean.exchange_rate
  const { data } = await apiClient.put(`/api/stores/${storeId}`, clean)
  return data
}

/**
 * PUT /api/stores/{store_id}/exchange-rate — `Stores Admin` per-store rate override.
 * Pass null to make the store use the system-wide exchange rate.
 * @param {number | string} storeId
 * @param {number | null} exchangeRate
 */
export async function updateStoreExchangeRate(storeId, exchangeRate) {
  const { data } = await apiClient.put(`/api/stores/${storeId}/exchange-rate`, {
    exchange_rate: exchangeRate,
  })
  return data
}

/**
 * POST /api/stores/{store_id}/convert-currency — admin or the store's seller. Rewrites every price of
 * the store at one rate and changes its currency with them; `dryRun` only says what it would do.
 * @param {number | string} storeId
 * @param {Parameters<typeof buildCurrencyConversionPayload>[0]} input
 */
export async function convertStoreCurrency(storeId, input) {
  const { data } = await apiClient.post(
    `/api/stores/${storeId}/convert-currency`,
    buildCurrencyConversionPayload(input),
    { timeout: STORE_PRICING_TIMEOUT_MS },
  )
  return normalizeCurrencyConversion(data)
}

/**
 * PUT /api/stores/{store_id}/contract-percent — admin only.
 * «رسم الاشتراك»: the percent, and who pays it — `customer` (added to every price the store's
 * customers see) or `merchant` (deducted from what the merchant is owed on each order).
 * 0 means none; at most 100. Stored prices are not rewritten, and placed orders keep the fee
 * they were bought with.
 * @param {number | string} storeId
 * @param {number} contractPercent
 * @param {'customer' | 'merchant'} [feeMode] — left out: unchanged
 */
export async function updateStoreContractPercent(storeId, contractPercent, feeMode) {
  const { data } = await apiClient.put(`/api/stores/${storeId}/contract-percent`, {
    contract_percent: contractPercent,
    ...(feeMode ? { fee_mode: feeMode } : {}),
  })
  return data
}

/**
 * PUT /api/stores/{store_id}/pin — admin only. Pins the store at the head of the
 * customer lists (`1` = first), or unpins it with `pinOrder: null`.
 * @param {number | string} storeId
 * @param {number | null} pinOrder
 * @param {string | null} [pinnedUntil] — last day, `YYYY-MM-DD`; null = until unpinned
 */
export async function setStorePin(storeId, pinOrder, pinnedUntil = null) {
  const { data } = await apiClient.put(`/api/stores/${storeId}/pin`, {
    pin_order: pinOrder,
    pinned_until: pinOrder == null ? null : pinnedUntil || null,
  })
  return data
}

/**
 * PATCH /api/stores/{store_id}/logo — multipart `logo` (binary).
 * @param {number | string} storeId
 * @param {File | Blob} logoFile
 */
export async function patchStoreLogo(storeId, logoFile) {
  if (!isFileLike(logoFile)) {
    throw new Error('Logo must be a file')
  }
  const body = toMultipart({ logo: logoFile })
  const { data } = await apiClient.patch(`/api/stores/${storeId}/logo`, body, multipartConfig())
  return data
}

/**
 * POST /api/stores/{store_id}/banner — multipart `banner_image`: the advertising banner inside
 * the store's page. One per store; a new picture replaces the old. Admin or the store's seller.
 * @param {number | string} storeId
 * @param {File | Blob} bannerFile
 */
export async function uploadStoreBanner(storeId, bannerFile) {
  if (!isFileLike(bannerFile)) {
    throw new Error('Banner must be a file')
  }
  const body = toMultipart({ banner_image: bannerFile })
  const { data } = await apiClient.post(`/api/stores/${storeId}/banner`, body, multipartConfig())
  return data
}

/**
 * DELETE /api/stores/{store_id}/banner
 * @param {number | string} storeId
 */
export async function deleteStoreBanner(storeId) {
  const { data } = await apiClient.delete(`/api/stores/${storeId}/banner`)
  return data
}

/**
 * DELETE /api/stores/{store_id}
 * @param {number | string} storeId
 */
export async function deleteStore(storeId) {
  await apiClient.delete(`/api/stores/${storeId}`)
}

/**
 * GET /api/stores/{store_id}/products/count — admin; every product, hidden ones included.
 * @param {number | string} storeId
 * @returns {Promise<number>}
 */
export async function getStoreProductsCount(storeId) {
  const { data } = await apiClient.get(`/api/stores/${storeId}/products/count`)
  return Number(data?.count ?? 0)
}

/**
 * DELETE /api/stores/{store_id}/products — admin; deletes every product of the
 * store for good (the store itself stays). Past orders keep their lines.
 * @param {number | string} storeId
 * @returns {Promise<number>} how many products were deleted
 */
export async function deleteStoreProducts(storeId) {
  const { data } = await apiClient.delete(`/api/stores/${storeId}/products`)
  return Number(data?.deleted ?? 0)
}

/**
 * PATCH /api/stores/{store_id}/toggle-active
 * @param {number | string} storeId
 * @param {boolean} isActive
 */
export async function toggleStoreActive(storeId, isActive) {
  const { data } = await apiClient.patch(`/api/stores/${storeId}/toggle-active`, {
    is_active: isActive,
  })
  return data
}

/**
 * PATCH /api/stores/{store_id}/set-brand
 * @param {number | string} storeId
 * @param {boolean} isBrand
 */
export async function setStoreBrand(storeId, isBrand) {
  const { data } = await apiClient.patch(`/api/stores/${storeId}/set-brand`, {
    is_brand: isBrand,
  })
  return data
}

/**
 * PATCH /api/stores/{store_id}/toggle-brand — flips `is_brand` (no request body).
 * @param {number | string} storeId
 */
export async function toggleStoreBrand(storeId) {
  const { data } = await apiClient.patch(`/api/stores/${storeId}/toggle-brand`)
  return data
}

/**
 * PATCH /api/stores/{store_id}/set-type — admin only.
 * @param {number | string} storeId
 * `mall` is refused (400) until the backend's mall cut-over.
 * @param {'syrian' | 'global' | 'restaurant' | 'pharmacy' | 'mall'} storeType
 */
export async function setStoreType(storeId, storeType) {
  const { data } = await apiClient.patch(`/api/stores/${storeId}/set-type`, {
    store_type: storeType,
  })
  return data
}

/**
 * GET /api/stores/{store_id}/prices/export — admin; the store's price sheet as .xlsx
 * (`product_id, name, price, new_price, category, stock`), any store type.
 * @param {number | string} storeId
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<{ blob: Blob, filename: string | null }>}
 */
export async function exportStorePrices(storeId, options = {}) {
  return exportPriceSheet(`/api/stores/${storeId}/prices/export`, options)
}

/**
 * POST /api/stores/{store_id}/prices/import — admin; multipart `file` (.xlsx/.xlsm).
 * A row with an empty or unknown `product_id` creates a product; unknown IDs are saved
 * as store-scoped external IDs so later imports update the same product. `category`
 * resolves within the store's section only, folding equivalent Arabic spellings. Returns
 * `{ store_id, store_name, total_rows, updated, created, linked, unchanged, skipped,
 * variants_updated, errors: [{ row, reason, raw }], unresolved_categories: [{ value, reason,
 * rows, suggestions: [{ id, path }] }], category_choices: [{ id, path }] }`.
 * Pass `fix` (`{ categoryMap, rows }`) to re-send the same file with the admin's category
 * choices, applying only those rows.
 * @param {number | string} storeId
 * @param {File | Blob} file
 * @param {{ categoryMap?: Record<string, number>, rows?: number[] }} [fix]
 */
export async function importStorePrices(storeId, file, fix) {
  return importPriceSheet(`/api/stores/${storeId}/prices/import`, file, fix)
}

/**
 * GET /api/stores/public/{store_id}
 * @param {number | string} storeId
 */
export async function getPublicStore(storeId) {
  const { data } = await apiClient.get(`/api/stores/public/${storeId}`)
  return data
}

// ── The whole store at once (`products.store_pricing` on the backend) ─────────

/**
 * POST /api/stores/{store_id}/products/offer — admin or the store's seller. Puts every
 * product of the store on one offer (percent or amount), or takes every offer off.
 * @param {number | string} storeId
 * @param {{ action: 'apply' | 'remove', discountType?: 'percent' | 'amount', value?: number, feeExempt?: boolean }} input
 */
export async function storeOffer(storeId, input) {
  const { data } = await apiClient.post(
    `/api/stores/${storeId}/products/offer`,
    buildStoreOfferPayload(input),
    { timeout: STORE_PRICING_TIMEOUT_MS },
  )
  return normalizeStoreOfferResult(data)
}

/**
 * DELETE /api/stores/{store_id}/fee-exemption — admin; the app's percentage is back on the store
 * now, its offer left as it is.
 * @param {number | string} storeId
 */
export async function endStoreFeeExemption(storeId) {
  const { data } = await apiClient.delete(`/api/stores/${storeId}/fee-exemption`)
  return data
}

/**
 * POST /api/stores/{store_id}/prices/adjust/preview — admin; what the price change would do,
 * computed the same way, with nothing written.
 * @param {number | string} storeId
 * @param {{ direction: 'increase' | 'decrease', percent: number, roundTo?: number | null }} input
 */
export async function previewStorePriceChange(storeId, input) {
  const { data } = await apiClient.post(
    `/api/stores/${storeId}/prices/adjust/preview`,
    buildPriceChangePayload({ ...input, expectedLastAdjustmentId: null }),
    { timeout: STORE_PRICING_TIMEOUT_MS },
  )
  return normalizePriceChangeResult(data)
}

/**
 * POST /api/stores/{store_id}/prices/adjust — admin; moves every price of the store by a
 * percent. `expectedLastAdjustmentId` (0 when none) makes a retried request a 409, not a
 * second raise.
 * @param {number | string} storeId
 * @param {{ direction: 'increase' | 'decrease', percent: number, roundTo?: number | null, expectedLastAdjustmentId: number }} input
 */
export async function adjustStorePrices(storeId, input) {
  const { data } = await apiClient.post(
    `/api/stores/${storeId}/prices/adjust`,
    buildPriceChangePayload(input),
    { timeout: STORE_PRICING_TIMEOUT_MS },
  )
  return normalizePriceChangeResult(data)
}

/**
 * GET /api/stores/{store_id}/prices/adjustments — admin; the latest price changes, newest first.
 * @param {number | string} storeId
 */
export async function listStorePriceAdjustments(storeId) {
  const { data } = await apiClient.get(`/api/stores/${storeId}/prices/adjustments`)
  return normalizeAdjustments(data)
}

/**
 * POST /api/stores/{store_id}/prices/adjustments/{id}/undo — admin; the latest change only.
 * Prices edited after it keep their current value and come back in `skipped`.
 * @param {number | string} storeId
 * @param {number} adjustmentId
 */
export async function undoStorePriceChange(storeId, adjustmentId) {
  const { data } = await apiClient.post(
    `/api/stores/${storeId}/prices/adjustments/${adjustmentId}/undo`,
    {},
    { timeout: STORE_PRICING_TIMEOUT_MS },
  )
  return normalizeUndoResult(data)
}
