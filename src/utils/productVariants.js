/** Helpers for product variant rows ↔ API (attributes color / optional size). */
import { extractProductImageStoragePath } from './mediaUrl.js'

export const VARIANT_STATUS_VALUES = ['active', 'inactive', 'out_of_stock']
export const STANDARD_VARIANT_VALUE = 'ستاندر'

/** Legacy placeholder values must not become selectable attributes in the customer app. */
export function isStandardVariantValue(value) {
  const normalized = String(value ?? '').trim().toLowerCase()
  return normalized === 'standard' || normalized === STANDARD_VARIANT_VALUE.toLowerCase()
}

/** i18n key per `validateCustomAttributes` error code, for `t(OPTION_ERROR_MESSAGE_KEYS[code])`. */
export const OPTION_ERROR_MESSAGE_KEYS = {
  invalidKey: 'products.variants.optionInvalidKey',
  duplicateKey: 'products.variants.optionDuplicateKey',
  missingValue: 'products.variants.optionMissingValue',
}

function normalizeVariantImagePath(raw) {
  if (raw == null || raw === '') return ''
  const s = String(raw).trim()
  const ex = extractProductImageStoragePath(s)
  return (ex || s).replace(/^\/+/, '')
}

/** Same idea as `extractImagePathsFromProductDto`: strings or objects with `image` / `url` / `path`. */
function pathFromVariantImageItem(item) {
  if (item == null) return ''
  if (typeof item === 'string') return normalizeVariantImagePath(item)
  if (typeof item === 'object') {
    const raw = item.image ?? item.url ?? item.path
    if (raw != null) return normalizeVariantImagePath(raw)
  }
  return ''
}

/** The image's own id — needed to target DELETE .../variants/{id}/images/{image_id}; a bare
 * string path (no id available) can't be deleted individually via the dedicated endpoint. */
function idFromVariantImageItem(item) {
  if (item == null || typeof item !== 'object') return null
  return item.id ?? null
}

export function normalizeVariantList(data) {
  if (Array.isArray(data)) return data
  if (data && Array.isArray(data.items)) return data.items
  if (data && Array.isArray(data.variants)) return data.variants
  return []
}

/**
 * Defensive de-dup by variant id. The API is expected to return each variant once, but a
 * backend join/pagination issue can occasionally repeat a row — without this, a repeated
 * variant DTO turns into a duplicated row in the editor UI. Entries without a parseable id
 * are kept as-is (nothing to de-dup them against).
 */
export function dedupeVariantListById(list) {
  if (!Array.isArray(list)) return []
  const seen = new Set()
  const result = []
  for (const v of list) {
    const vid = parseVariantIdFromDto(v)
    if (vid == null) {
      result.push(v)
      continue
    }
    if (seen.has(vid)) continue
    seen.add(vid)
    result.push(v)
  }
  return result
}

/** Lowest `price` among a product's variants, or null when there are none priced. */
export function getMinVariantPrice(variants) {
  if (!Array.isArray(variants) || variants.length === 0) return null
  const prices = variants
    .map((v) => Number(v?.price))
    .filter((p) => Number.isFinite(p) && p > 0)
  if (prices.length === 0) return null
  return Math.min(...prices)
}

/** First non-blank value — API sends `value_ar`/`attribute_key_ar` as `""` (not null) when unset, so `??` alone keeps the blank. */
export function firstNonEmpty(...values) {
  for (const v of values) {
    if (v == null) continue
    const s = String(v).trim()
    if (s !== '') return s
  }
  return ''
}

/**
 * Text that fills an attribute value without naming anything. Some older products carry `—` in
 * `value_en` with the real text in `value_ar` («—» / «لعلاج تلف الشعر»); the customer app reads
 * the Arabic one, so must the editor. Same list as the server's `PLACEHOLDER_VALUES`
 * (core/variant_matching.py).
 */
const PLACEHOLDER_ATTRIBUTE_VALUES = new Set(['—', '–', '-', '--', 'null', 'none', 'n/a', 'na', '؟', '?'])

/** True for a value like `—` that the server treats as no value at all. */
export function isPlaceholderAttributeValue(value) {
  return PLACEHOLDER_ATTRIBUTE_VALUES.has(String(value ?? '').trim().toLowerCase())
}

/** The first value that names something: blanks and placeholders such as `—` are skipped. */
export function firstMeaningful(...values) {
  return firstNonEmpty(...values.filter((v) => !isPlaceholderAttributeValue(v)))
}

export function attrByKey(attrs, key) {
  if (!Array.isArray(attrs)) return ''
  const normalizedKey = String(key ?? '').trim().toLowerCase()
  const hit = attrs.find(
    (a) => String(a?.attribute_key ?? a?.key ?? '').trim().toLowerCase() === normalizedKey,
  )
  // The mobile app uses value_en for selection and resolve-variant. Keep that canonical value
  // inside the dashboard too, otherwise editing an Arabic UI response can overwrite value_en.
  // A placeholder value_en (`—`) names nothing: the real value is then the Arabic one.
  return firstMeaningful(hit?.value_en, hit?.value, hit?.value_ar)
}

/** Fixed attribute keys handled by their own `color`/`size` fields — everything else is a custom option. */
const FIXED_ATTRIBUTE_KEYS = new Set(['color', 'size'])

/**
 * True when a variant row has NO real customer-facing identity at all — color and size are each
 * either blank or the legacy "ستاندر"/"Standard" placeholder, and there's no custom option either.
 * This is the shape of the single fake variant every product used to get before the real variant
 * system existed (just to satisfy a backend constraint), and it's the ONLY case where the
 * placeholder should be treated as "nothing". Once a row carries any other real identity — a
 * genuine color, a genuine size, or a real custom option — an explicit "Standard" pick on
 * whichever axis is left is a deliberate choice (e.g. "Yellow, one size") and must be kept, not
 * silently dropped. (Row shape: `color`/`size` strings + `customAttributes: [{ name, value }]`.)
 */
function isBarePlaceholderVariantRow({ color, size, customAttributes }) {
  const hasCustomContent = (Array.isArray(customAttributes) ? customAttributes : []).some(
    (a) => String(a?.name ?? '').trim() && String(a?.value ?? '').trim(),
  )
  const c = String(color ?? '').trim()
  const s = String(size ?? '').trim()
  return !hasCustomContent && (c === '' || isStandardVariantValue(c)) && (s === '' || isStandardVariantValue(s))
}

/**
 * Same check as `isBarePlaceholderVariantRow` but reading directly off an API variant's raw
 * `attributes` array (shape: `[{ attribute_key | key, value_en | value | value_ar }]`), used when
 * a variant is first loaded from the server.
 */
function isBarePlaceholderApiVariant(attrs) {
  if (!Array.isArray(attrs)) return false
  let sawAny = false
  for (const attribute of attrs) {
    const key = String(attribute?.attribute_key ?? attribute?.key ?? '').trim().toLowerCase()
    const value = firstMeaningful(attribute?.value_en, attribute?.value, attribute?.value_ar)
    if (!value) continue
    sawAny = true
    if (!FIXED_ATTRIBUTE_KEYS.has(key)) return false // a real custom option = real identity
    if (!isStandardVariantValue(value)) return false // a real color/size = real identity
  }
  return sawAny
}

/**
 * Backend `VariantAttribute.attribute_key` constraint: must start with a letter (any language —
 * the backend now accepts Arabic keys, not just ASCII), followed by letters, digits, or underscore.
 * No spaces/colons/commas — those are the delimiters in the `attr=key:value,key2:value2` query format.
 */
export const CUSTOM_ATTRIBUTE_KEY_PATTERN = /^[\p{L}][\p{L}\p{N}_]*$/u

/**
 * Common option names with Arabic/English labels, offered as quick picks. Picking one still maps
 * both languages to the same canonical key (rather than the raw Arabic label) so that filtering by
 * this attribute (`attr=weight:...`) stays consistent across products regardless of which language
 * the seller typed in — freeform Arabic (or any language) names are also accepted for anything not
 * in this list, since the backend now stores non-ASCII keys directly.
 */
export const CUSTOM_ATTRIBUTE_PRESETS = [
  { key: 'model', ar: 'الموديل', en: 'Model' },
  { key: 'type', ar: 'النوع', en: 'Type' },
  { key: 'weight', ar: 'الوزن', en: 'Weight' },
  { key: 'material', ar: 'الخامة', en: 'Material' },
  { key: 'fabric', ar: 'القماش', en: 'Fabric' },
  { key: 'style', ar: 'الطراز', en: 'Style' },
  { key: 'scent', ar: 'الرائحة', en: 'Scent' },
  { key: 'volume', ar: 'الحجم', en: 'Volume' },
  { key: 'capacity', ar: 'السعة', en: 'Capacity' },
  { key: 'dimensions', ar: 'الأبعاد', en: 'Dimensions' },
  { key: 'brand', ar: 'العلامة التجارية', en: 'Brand' },
]

const ARABIC_LETTER = /[\u0600-\u06FF]/

/**
 * Arabic option title sent as `key_ar` — what the customer reads above the option's choices. Left
 * blank, the app printed «يرجى اختيار » with nothing after it.
 * @param {string} key — the attribute key (`color`, `size`, a preset key, or a custom one)
 * @param {string} [name] — the name the merchant typed, used when it is Arabic
 */
export function arabicAttributeKeyName(key, name = '') {
  if (key === 'color') return 'اللون'
  if (key === 'size') return 'المقاس'
  const preset = CUSTOM_ATTRIBUTE_PRESETS.find((p) => p.key === key)
  if (preset) return preset.ar
  const typed = String(name ?? '').trim()
  if (ARABIC_LETTER.test(typed)) return typed
  return ARABIC_LETTER.test(String(key ?? '')) ? String(key) : ''
}

/** Localized label for a preset's technical `key`, or the raw key when it isn't a known preset. */
export function labelForCustomAttributeKey(key, lang = 'ar') {
  const preset = CUSTOM_ATTRIBUTE_PRESETS.find((p) => p.key === key)
  if (!preset) return key
  return lang === 'ar' ? preset.ar : preset.en
}

/**
 * Resolve a user-typed option name to the `attribute_key` the API stores: a preset's Arabic/English
 * label resolves to that preset's canonical key; anything else that satisfies the backend's key
 * format (starts with a letter, then letters/digits/underscore — Arabic or English) is used as-is.
 * Returns '' when it matches neither (e.g. contains spaces, digits-first, or punctuation).
 */
export function resolveCustomAttributeKey(input) {
  const raw = String(input ?? '').trim()
  if (!raw) return ''
  const preset = CUSTOM_ATTRIBUTE_PRESETS.find(
    (p) => p.key === raw.toLowerCase() || p.ar === raw || p.en.toLowerCase() === raw.toLowerCase(),
  )
  if (preset) return preset.key
  return CUSTOM_ATTRIBUTE_KEY_PATTERN.test(raw) ? raw.toLowerCase() : ''
}

/**
 * The API `attribute_key` to send for a custom-attribute row: its original stored key when the
 * admin hasn't changed what's displayed (`name` still equals the label it was loaded with), or a
 * freshly resolved key when it's a new row or the admin actually edited/replaced it. Never
 * re-resolves a key that's just round-tripping unchanged — that's what silently rewrites an
 * Arabic key to its English preset slug (see `customAttributesFromApi`'s comment).
 * @param {{ name?: string, storedAttributeKey?: string, canonicalName?: string }} attr
 */
export function customAttributeKeyForRow(attr) {
  const keyUnchanged =
    Boolean(attr?.storedAttributeKey) &&
    String(attr?.name ?? '').trim() === String(attr?.canonicalName ?? '').trim()
  return keyUnchanged
    ? String(attr.storedAttributeKey).trim()
    : resolveCustomAttributeKey(attr?.name)
}

export function makeCustomAttributeRowKey() {
  return `ca_${Math.random().toString(36).slice(2, 11)}`
}

export function emptyCustomAttribute() {
  return { key: makeCustomAttributeRowKey(), name: '', value: '' }
}

/**
 * @param {Record<string, unknown>[] | undefined} attrs — API variant `attributes`
 * @param {string} [lang] — current UI language, for showing a preset's Arabic/English label
 */
export function customAttributesFromApi(attrs, lang = 'ar') {
  if (!Array.isArray(attrs)) return []
  return attrs
    .filter((a) => !FIXED_ATTRIBUTE_KEYS.has(String(a?.attribute_key ?? a?.key ?? '')))
    .map((a) => {
      const storedAttributeKey = String(a?.attribute_key ?? a?.key ?? '')
      const value = firstMeaningful(a?.value_en, a?.value, a?.value_ar)
      const label = labelForCustomAttributeKey(storedAttributeKey, lang)
      return {
        key: makeCustomAttributeRowKey(),
        name: label,
        value,
        // Preserved verbatim so a re-save can send back exactly what the backend stored, instead
        // of re-resolving the *displayed* label through the preset table — which is lossy for a
        // key that isn't a preset (e.g. an Arabic key like "الوزن" gets silently rewritten to the
        // preset's English slug "weight" the moment its label round-trips). PATCH replaces the
        // whole attribute set on every save, so a wrongly re-resolved key or a blank Arabic field
        // here doesn't just mislabel the row — it overwrites/erases what's actually stored.
        // buildVariantAttributes / variantIdentityKey use these instead of re-resolving, but only
        // while the admin hasn't actually changed what's shown (see canonicalName below).
        storedAttributeKey,
        storedKeyAr: a?.attribute_key_ar != null ? String(a.attribute_key_ar) : '',
        storedValue: value,
        storedValueAr: a?.value_ar != null ? String(a.value_ar) : '',
        // The label as computed at load time — compared against the row's current `name` to
        // detect whether the admin actually edited the key (typed something new / picked a
        // different preset) versus left it untouched.
        canonicalName: label,
      }
    })
}

/**
 * @param {{ name: string, value: string }[]} customAttributes
 * @returns {string | null} — error code: 'invalidKey' | 'duplicateKey' | 'missingValue' | null when valid
 */
export function validateCustomAttributes(customAttributes) {
  if (!Array.isArray(customAttributes)) return null
  const seen = new Set()
  for (const attr of customAttributes) {
    const name = String(attr?.name ?? '').trim()
    const value = String(attr?.value ?? '').trim()
    if (!name && !value) continue
    // The key the row will actually be saved under: an option made by the builder carries it
    // explicitly, so a name with a space («نوع الحماية») is valid there.
    const resolvedKey = customAttributeKeyForRow(attr)
    if (!resolvedKey) return 'invalidKey'
    if (!value) return 'missingValue'
    if (seen.has(resolvedKey)) return 'duplicateKey'
    seen.add(resolvedKey)
  }
  return null
}

export function makeVariantRowKey() {
  return `vr_${Math.random().toString(36).slice(2, 11)}`
}

/** Resolve numeric variant id from API shapes (`id`, `variant_id`, `pk`). */
export function parseVariantIdFromDto(v) {
  if (v == null || typeof v !== 'object') return null
  const raw = v.id ?? v.variant_id ?? v.pk
  if (raw == null || raw === '') return null
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : null
}

/**
 * The row's own "Offer price" field, exactly as the seller typed it — NOT what gets sent to the
 * API's `compare_price`. Only used to check whether the offer price was filled in at all; for what
 * actually goes in each API field, see `resolveVariantApiPrice` / `resolveVariantApiComparePrice`.
 */
export function variantComparePriceForApi(row) {
  if (!row?.is_offer) return null
  const v = Number(row?.compare_price)
  if (!Number.isFinite(v) || v <= 0) return null
  return v
}

/** True when row has offer on but no valid promotional price (`compare_price`). */
export function isVariantOfferPriceMissing(row) {
  if (!row?.is_offer) return false
  return variantComparePriceForApi(row) == null
}

/**
 * API `price` is what the customer is actually charged. The UI's "Price" field is the regular
 * price and "Offer price" is the discounted one, so on offer these must SWAP when sent to the
 * API: the offer (lower) number becomes `price`, and the regular (higher) number becomes
 * `compare_price` — the backend requires `compare_price > price` (it's a "was X, now Y" reference
 * price, not a second promotional price). Falls back to the regular price when the offer price is
 * missing/invalid so an in-progress row still has *some* price rather than `NaN`.
 */
export function resolveVariantApiPrice(row) {
  const offerPrice = variantComparePriceForApi(row)
  if (offerPrice != null) return offerPrice
  return Number(row?.price)
}

/** Counterpart to `resolveVariantApiPrice` — the regular (higher) price, sent as `compare_price`
 * only while on offer with a valid offer price entered. See `resolveVariantApiPrice` for why. */
export function resolveVariantApiComparePrice(row) {
  if (variantComparePriceForApi(row) == null) return null
  const regularPrice = Number(row?.price)
  return Number.isFinite(regularPrice) && regularPrice > 0 ? regularPrice : null
}

/** Normalized `status` for PATCH (`active` | `inactive` | `out_of_stock`). */
export function variantStatusForApiRow(row) {
  const st = String(row?.status ?? 'active')
  return VARIANT_STATUS_VALUES.includes(st) ? st : 'active'
}

/** True when the row will be saved as an active variant. */
export function isActiveVariantRow(row) {
  return variantStatusForApiRow(row) === 'active'
}

/** Non-negative integer `stock_quantity` for the API, or `null` when left blank/invalid. */
export function variantStockQuantityForApi(row) {
  if (row?.stock_quantity == null || row.stock_quantity === '') return null
  const n = Number(row.stock_quantity)
  if (!Number.isFinite(n) || n < 0) return null
  return Math.floor(n)
}

export function emptyVariantRow() {
  return {
    key: makeVariantRowKey(),
    variantId: null,
    /** From GET variant `product_id` — used to validate DELETE targets the right product */
    productId: null,
    color: '',
    /** Original color value returned by the API. The editor may show the product's canonical HEX
     * instead, but ordinary edits must keep this backend-compatible value in variant payloads. */
    storedColor: '',
    /** Canonical product color currently shown in the editor when it differs from storedColor. */
    canonicalColor: '',
    size: '',
    /** @type {{ key: string, name: string, value: string }[]} arbitrary options beyond color/size, e.g. weight, material */
    customAttributes: [],
    price: '',
    compare_price: '',
    sku: '',
    stock_quantity: '',
    is_offer: false,
    status: 'active',
    /** @type {{ id: number | string, path: string }[]} images already saved on the variant (API
     * `images`) — `id` targets DELETE .../variants/{id}/images/{image_id} */
    existingImages: [],
    /** @type {File[]} new files — uploaded via the dedicated per-variant images endpoint once the
     * variant exists (create: right after the variant is created; edit: right after update) */
    imageFiles: [],
    /** The options a saved variant had when it was loaded (see `attributesSignature`); blank for
     * a new row. A save sends the options only when they differ from these. */
    loadedAttributes: '',
    /** Its stock when it was loaded, for the same reason; blank for a new row. */
    loadedStock: '',
  }
}

/**
 * @param {Record<string, unknown>} v — API variant object
 * @param {string} [lang] — current UI language, for showing custom-option presets in Arabic/English
 */
export function mapApiVariantToRow(v, lang = 'ar') {
  const attrs = v?.attributes
  const color = attrByKey(attrs, 'color')
  const size = attrByKey(attrs, 'size')
  const st = String(v?.status ?? 'active')
  const imgs = Array.isArray(v?.images)
    ? v.images
        .map((item) => ({ id: idFromVariantImageItem(item), path: pathFromVariantImageItem(item) }))
        .filter((img) => img.path)
    : []
  const vid = parseVariantIdFromDto(v)
  const pid =
    v?.product_id != null && v?.product_id !== ''
      ? Number(v.product_id)
      : null

  // Inverse of resolveVariantApiPrice/resolveVariantApiComparePrice: while on offer, the API's
  // `price` is the discounted charge and `compare_price` is the regular reference price — the
  // opposite of the UI's "Price" (regular) / "Offer price" (discounted) fields, so swap back.
  const isOffer = Boolean(v?.is_offer)
  const regularPrice = isOffer && v?.compare_price != null ? v.compare_price : v?.price
  const offerPrice = isOffer && v?.compare_price != null ? v?.price : null

  const row = {
    key: makeVariantRowKey(),
    variantId: vid,
    productId: Number.isFinite(pid) && pid > 0 ? pid : null,
    color,
    // The readable name the server keeps next to a color code (`#70A8AC` → «أزرق مخضر»): display
    // only, never sent back — the server derives it again from the code on every save.
    colorName: colorNameFromApi(attrs, color),
    storedColor: color,
    canonicalColor: color,
    size,
    customAttributes: customAttributesFromApi(attrs, lang),
    price: regularPrice != null ? String(regularPrice) : '',
    compare_price: offerPrice != null ? String(offerPrice) : '',
    sku: v?.sku != null ? String(v.sku) : '',
    stock_quantity: v?.stock_quantity != null ? String(v.stock_quantity) : '',
    is_offer: Boolean(v?.is_offer),
    status: VARIANT_STATUS_VALUES.includes(st) ? st : 'active',
    // Checked across the WHOLE attribute set, not attribute-by-attribute — a variant with a real
    // color (`أصفر`) and `size: "ستاندر"` has genuine identity via its color and must not be
    // flagged as a bare legacy placeholder just because one axis happens to equal that string.
    hasLegacyStandardAttribute: isBarePlaceholderApiVariant(attrs),
    existingImages: imgs,
    imageFiles: [],
    loadedAttributes: '',
    loadedStock: v?.stock_quantity != null ? String(v.stock_quantity) : '',
  }
  row.loadedAttributes = attributesSignature(buildVariantAttributes(row))
  return row
}

const HEX_COLOR_VALUE_PATTERN = /^#[0-9a-f]{6}$/i

/**
 * The color's readable name from an API variant's attributes: its `value_ar` (where the server
 * writes the name it derives from a color code), when that differs from the color value itself.
 *
 * @param {Record<string, unknown>[] | undefined} attrs
 * @param {string} color — the color value the row keeps (`value_en`)
 */
function colorNameFromApi(attrs, color) {
  if (!Array.isArray(attrs)) return ''
  const hit = attrs.find(
    (a) => String(a?.attribute_key ?? a?.key ?? '').trim().toLowerCase() === 'color',
  )
  const name = String(hit?.value_ar ?? '').trim()
  if (!name || HEX_COLOR_VALUE_PATTERN.test(name)) return ''
  return name.toLowerCase() === String(color ?? '').trim().toLowerCase() ? '' : name
}

/**
 * The product owns the canonical selectable color list. Older/imported variants may still return
 * generated names (for example `Charcoal`) while the product now declares the corresponding HEX
 * values (for example `#4E2A50`). In that state the editor used to treat the names and HEX values
 * as different combinations and create a second, image-less set of variants.
 *
 * When every declared product color is HEX and the number of distinct variant colors matches,
 * reconcile the variant color groups by their stable API order. Existing exact HEX matches are
 * paired first; the remaining groups are paired in order. Variant ids, images, prices, and all
 * other fields remain untouched.
 *
 * @param {ReturnType<typeof mapApiVariantToRow>[]} rows
 * @param {unknown[]} productColors
 */
export function reconcileVariantColorsWithProductOptions(rows, productColors = []) {
  const declared = []
  const declaredKeys = new Set()
  for (const raw of Array.isArray(productColors) ? productColors : []) {
    const value = String(raw ?? '').trim()
    const key = value.toLowerCase()
    if (!value || declaredKeys.has(key)) continue
    declaredKeys.add(key)
    declared.push(value)
  }
  if (declared.length === 0 || !declared.every((value) => HEX_COLOR_VALUE_PATTERN.test(value))) {
    return rows
  }

  const variantColors = []
  const variantKeys = new Set()
  for (const row of Array.isArray(rows) ? rows : []) {
    const value = String(row?.color ?? '').trim()
    const key = value.toLowerCase()
    if (!value || variantKeys.has(key)) continue
    variantKeys.add(key)
    variantColors.push(value)
  }
  if (variantColors.length !== declared.length) return rows

  const mapping = new Map()
  const usedDeclared = new Set()
  for (const variantColor of variantColors) {
    const key = variantColor.toLowerCase()
    const exact = declared.find((value) => value.toLowerCase() === key)
    if (!exact) continue
    mapping.set(key, exact)
    usedDeclared.add(exact.toLowerCase())
  }

  const remainingVariantColors = variantColors.filter(
    (value) => !mapping.has(value.toLowerCase()),
  )
  const remainingDeclared = declared.filter(
    (value) => !usedDeclared.has(value.toLowerCase()),
  )
  if (remainingVariantColors.length !== remainingDeclared.length) return rows
  remainingVariantColors.forEach((value, index) => {
    mapping.set(value.toLowerCase(), remainingDeclared[index])
  })

  return (Array.isArray(rows) ? rows : []).map((row) => {
    const current = String(row?.color ?? '').trim()
    const canonical = mapping.get(current.toLowerCase())
    return canonical && canonical !== current
      ? {
          ...row,
          color: canonical,
          storedColor: String(row?.storedColor ?? '').trim() || current,
          canonicalColor: canonical,
        }
      : row
  })
}

export function variantComboKey(color, size) {
  return `${String(color ?? '').trim().toLowerCase()}|${String(size ?? '').trim().toLowerCase()}`
}

/**
 * Full identity of a row's attribute set (color + size + resolved custom options), for duplicate
 * detection — plain color/size combo alone isn't enough once both can be blank and rows are
 * distinguished only by their custom options (e.g. two color-less rows with different `material`).
 * @param {typeof emptyVariantRow()} row
 */
export function variantIdentityKey(row) {
  const base = variantComboKey(row.color, row.size)
  const custom = (Array.isArray(row.customAttributes) ? row.customAttributes : [])
    .map((attr) => {
      const key = customAttributeKeyForRow(attr)
      const value = String(attr?.value ?? '').trim().toLowerCase()
      return key && value ? `${key}:${value}` : ''
    })
    .filter(Boolean)
    .sort()
    .join(',')
  return `${base}|${custom}`
}

/**
 * @param {typeof emptyVariantRow()} row
 */
export function buildVariantAttributes(row) {
  const displayedColor = String(row.color ?? '').trim()
  const storedColor = String(row.storedColor ?? '').trim()
  const canonicalColor = String(row.canonicalColor ?? '').trim()
  // The backend currently requires human-readable color names in variant attributes even though
  // the product's `colors` array is HEX. When reconciliation only changed how an existing color is
  // displayed, retain its original API value so price/stock/image edits are not rejected. If the
  // user actually changes the color, use the newly selected value.
  const color =
    storedColor &&
    canonicalColor &&
    displayedColor.toLowerCase() === canonicalColor.toLowerCase()
      ? storedColor
      : displayedColor
  const size = String(row.size ?? '').trim()
  // Only a row with NO other real identity omits the placeholder entirely (see
  // isBarePlaceholderVariantRow) — e.g. a row with a real color and size "ستاندر" keeps both.
  const bare = isBarePlaceholderVariantRow({ color, size, customAttributes: row.customAttributes })
  const attributes = []
  if (color && !bare) {
    attributes.push({ key: 'color', key_ar: 'اللون', value_en: color, sort_order: 0 })
  }
  if (size && !bare) {
    attributes.push({ key: 'size', key_ar: 'المقاس', value_en: size, sort_order: attributes.length })
  }

  let sortOrder = attributes.length
  const seen = new Set(attributes.map((a) => a.key))
  for (const attr of Array.isArray(row.customAttributes) ? row.customAttributes : []) {
    const value = String(attr?.value ?? '').trim()
    if (!value) continue
    const resolvedKey = customAttributeKeyForRow(attr)
    if (!resolvedKey || seen.has(resolvedKey)) continue
    seen.add(resolvedKey)
    const entry = { key: resolvedKey, value_en: value, sort_order: sortOrder }
    // PATCH replaces the whole attribute set on every save, so an omitted key_ar/value_ar isn't
    // "left alone" server-side — it's written as "". Only resend them when we can trust they still
    // match: the key came from this exact stored row (not a newly typed/edited one) and the value
    // hasn't changed either (an old Arabic translation paired with a new English value would be
    // wrong, not just stale).
    if (resolvedKey === attr?.storedAttributeKey && attr.storedKeyAr) {
      entry.key_ar = attr.storedKeyAr
    } else {
      const keyAr = arabicAttributeKeyName(resolvedKey, attr?.name)
      if (keyAr) entry.key_ar = keyAr
    }
    if (value === String(attr?.storedValue ?? '').trim() && attr?.storedValueAr) {
      entry.value_ar = attr.storedValueAr
    }
    attributes.push(entry)
    sortOrder += 1
  }
  return attributes
}

/**
 * Images are never part of this JSON body — per the backend's variant-system doc, variant images
 * are managed exclusively through the dedicated multipart endpoint
 * (`POST/DELETE .../variants/{id}/images` and `.../images/{image_id}`, see productService.js). Sending an
 * `images` array here was silently ignored by the backend (not part of its schema) and was the
 * actual cause of newly attached variant images not persisting.
 *
 * @param {typeof emptyVariantRow()} row
 */
export function buildVariantCreatePayload(row) {
  /** @type {Record<string, unknown>} */
  const payload = {
    price: resolveVariantApiPrice(row),
    compare_price: resolveVariantApiComparePrice(row),
    sku: String(row.sku ?? '').trim() || null,
    is_offer: Boolean(row.is_offer),
    attributes: buildVariantAttributes(row),
  }
  // Backend defaults an omitted stock_quantity to 0, which can make the new variant out of stock.
  // A blank stock must therefore never reach the create endpoint as 0/omitted: default to 1.
  const stockQuantity = variantStockQuantityForApi(row)
  payload.stock_quantity = stockQuantity != null ? stockQuantity : 1
  return payload
}

/**
 * Images are never part of this JSON body — see buildVariantCreatePayload's note.
 * @param {typeof emptyVariantRow()} row
 */
/** The options a variant row would send, as text: equal means the options weren't changed. */
export function attributesSignature(attributes) {
  return JSON.stringify(Array.isArray(attributes) ? attributes : [])
}

export function buildVariantUpdatePayload(row) {
  const attributes = buildVariantAttributes(row)
  /** @type {Record<string, unknown>} */
  const payload = {
    price: resolveVariantApiPrice(row),
    compare_price: resolveVariantApiComparePrice(row),
    sku: String(row.sku ?? '').trim() || null,
    is_offer: Boolean(row.is_offer),
    status: variantStatusForApiRow(row),
  }
  // The API validates an explicitly supplied attribute list as non-empty. Omitting the field
  // preserves an existing standard variant's legacy attributes while allowing its price/status
  // to be edited.
  //
  // Omitted too when the options are the ones the variant was loaded with: the server then keeps
  // them exactly as stored. Resending them rewrote what the editor doesn't hold — an older
  // variant's Arabic color name («Black» / «أسود» became «Black» / «») — on a price-only edit.
  const unchanged =
    Boolean(row?.loadedAttributes) && attributesSignature(attributes) === row.loadedAttributes
  if (attributes.length > 0 && !unchanged) payload.attributes = attributes
  // Only a stock that was changed: resending the loaded one with a price edit put back what orders
  // took while the page was open.
  const stockQuantity = variantStockQuantityForApi(row)
  if (stockQuantity != null && String(stockQuantity) !== row?.loadedStock) payload.stock_quantity = stockQuantity
  return payload
}

/** True when a row has any identifying content (color, size, or a custom option with name+value). */
function variantRowHasContent(row) {
  const color = String(row?.color ?? '').trim()
  const size = String(row?.size ?? '').trim()
  if (color || size) return true
  const customAttrs = Array.isArray(row?.customAttributes) ? row.customAttributes : []
  return customAttrs.some((a) => String(a?.name ?? '').trim() && String(a?.value ?? '').trim())
}

// Declared colors/sizes are plain values here — including "ستاندر"/"Standard" when that's
// genuinely what the seller declared (e.g. one general size for the whole product).
function uniqueOptions(values) {
  const seen = new Set()
  const out = []
  for (const value of Array.isArray(values) ? values : []) {
    const option = String(value ?? '').trim()
    const key = option.toLowerCase()
    if (!option || seen.has(key)) continue
    seen.add(key)
    out.push(option)
  }
  return out
}

/**
 * Per-row cleanup only — does NOT add new rows for color/size combinations the admin hasn't
 * added. Clears a row's color/size when it has no other real identity (see
 * isBarePlaceholderVariantRow), and lets a product's single declared size apply automatically to
 * a row that has a color but no size picked. This is what `ProductCreatePage`/`ProductEditPage`
 * call on every save — they must NOT auto-generate the full color × size grid: past behavior did
 * that unconditionally on every save, which kept re-creating a blank variant for any combination
 * the admin had deliberately deleted (that combo has no row → looked "missing" → got recreated),
 * and force-created every combination even when only some were wanted (3 sizes × 2 colors doesn't
 * mean all 6 combos are meant to exist). See DASHBOARD_DATA_INTEGRITY_REPORT.md-adjacent
 * discussion — this was the dominant source of unwanted/"duplicate" variants, separate from the
 * variants-fetch-failure bug fixed earlier.
 *
 * @param {ReturnType<typeof emptyVariantRow>[]} rows
 * @param {unknown[]} [productSizes]
 */
export function normalizeVariantRowAttributes(rows, productSizes = []) {
  const source = (Array.isArray(rows) ? rows : []).filter((row) => {
    const price = Number(row?.price)
    return row?.variantId != null || variantRowHasContent(row) || (Number.isFinite(price) && price > 0)
  })

  const sizes = uniqueOptions(productSizes)
  // A single declared size applies to every real (non-bare) row automatically — a product with
  // one general size ("ستاندر" or otherwise) shouldn't make the seller pick it manually per row.
  const soleDeclaredSize = sizes.length === 1 ? sizes[0] : null

  // Only a row with no other real identity gets its color/size cleared (see
  // isBarePlaceholderVariantRow) — a row that already has a real color either keeps its explicit
  // size exactly as picked, or — if left blank — inherits the product's single declared size.
  return source.map((row) => {
    const color = String(row?.color ?? '').trim()
    const rawSize = String(row?.size ?? '').trim()
    const bare = isBarePlaceholderVariantRow({ color, size: rawSize, customAttributes: row?.customAttributes })
    const size = bare ? '' : rawSize || soleDeclaredSize || ''
    return {
      ...row,
      color: bare ? '' : color,
      size,
      hasLegacyStandardAttribute: Boolean(row?.hasLegacyStandardAttribute) || bare,
    }
  })
}

/**
 * Generate every real color/size combination selected on the product form — the FULL cartesian
 * product of declared colors × sizes, filling in any combo without a row. A missing axis is
 * omitted from the variant attributes because the mobile app renders every received attribute as
 * a required selector. Legacy `standard` / `ستاندر` placeholders are removed and, where possible,
 * their existing rows are reused for the real product combinations.
 *
 * Only for the one-time legacy-variant migration tool, which genuinely wants to expand a
 * variant-less product into its full declared grid. `ProductCreatePage`/`ProductEditPage` must
 * NOT call this on every save — see `normalizeVariantRowAttributes`'s doc for why.
 *
 * @param {ReturnType<typeof emptyVariantRow>[]} rows
 * @param {unknown[]} [productColors]
 * @param {unknown[]} [productSizes]
 */
export function withStandardVariantAttributes(rows, productColors = [], productSizes = []) {
  const standardized = normalizeVariantRowAttributes(rows, productSizes)
  const colors = uniqueOptions(productColors)
  const sizes = uniqueOptions(productSizes)

  if (colors.length === 0 && sizes.length === 0) return standardized

  const colorAxis = colors.length > 0 ? colors : ['']
  const sizeAxis = sizes.length > 0 ? sizes : ['']
  const existingCombos = new Set(
    standardized.map((row) => variantComboKey(row.color, row.size)),
  )
  const completed = [...standardized]
  for (const color of colorAxis) {
    for (const size of sizeAxis) {
      const combo = variantComboKey(color, size)
      if (existingCombos.has(combo)) continue
      existingCombos.add(combo)
      const reusableIndex = completed.findIndex(
        (row) =>
          row.hasLegacyStandardAttribute &&
          !row.color &&
          !row.size &&
          !(Array.isArray(row.customAttributes) && row.customAttributes.length > 0),
      )
      if (reusableIndex >= 0) {
        completed[reusableIndex] = {
          ...completed[reusableIndex],
          color,
          size,
          hasLegacyStandardAttribute: false,
        }
      } else {
        completed.push({ ...emptyVariantRow(), color, size })
      }
    }
  }
  return completed
}

/**
 * Rows with content (color/size/custom option) but no valid price — a price is still required by
 * the API per variant, so these need either a manual price or `withDefaultedVariantPrices` before
 * save. Used to surface a clear "enter a price" error instead of silently dropping the row.
 * @param {ReturnType<typeof emptyVariantRow>[]} rows
 */
export function getIncompleteVariantRows(rows) {
  return (Array.isArray(rows) ? rows : []).filter((row) => {
    const price = Number(row?.price)
    return variantRowHasContent(row) && (!Number.isFinite(price) || price <= 0)
  })
}

/**
 * Rows with content but a blank/invalid price inherit the product's own price — so a variant
 * distinguished only by a custom option (e.g. "material: cotton") doesn't force re-typing the
 * price when the product already has one.
 * @param {ReturnType<typeof emptyVariantRow>[]} rows
 * @param {number | string} basePrice
 */
export function withDefaultedVariantPrices(rows, basePrice) {
  const base = Number(basePrice)
  if (!Number.isFinite(base) || base <= 0) return rows
  return (Array.isArray(rows) ? rows : []).map((row) => {
    const price = Number(row?.price)
    if (Number.isFinite(price) && price > 0) return row
    if (!variantRowHasContent(row)) return row
    return { ...row, price: String(base) }
  })
}

/**
 * Rows user intends to save. Color, size, SKU, and custom options are all optional — the only
 * requirement is a valid price, so a row with just an option/value (no color) still saves.
 * @param {ReturnType<typeof emptyVariantRow>[]} rows
 */
export function getValidVariantRowsForSave(rows) {
  const out = []
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    const price = Number(row.price)
    if (!Number.isFinite(price) || price <= 0) continue
    out.push(row)
  }
  return out
}

/**
 * @param {ReturnType<typeof emptyVariantRow>[]} validRows
 * @returns {string | null} error code
 */
export function findDuplicateVariantCombo(validRows) {
  const seen = new Set()
  for (let i = 0; i < validRows.length; i++) {
    const k = variantIdentityKey(validRows[i])
    if (seen.has(k)) return k
    seen.add(k)
  }
  return null
}

/** What a variant row would PATCH, as text — equal before and after means nothing to save. */
export function variantUpdateFingerprint(row) {
  return JSON.stringify(buildVariantUpdatePayload(row))
}

/** A create entry for `POST .../variants/batch`: a variant switched off before saving starts off. */
export function buildVariantBatchCreatePayload(row) {
  const payload = buildVariantCreatePayload(row)
  if (variantStatusForApiRow(row) === 'inactive') payload.status = 'inactive'
  return payload
}

/**
 * Everything one save changes, as a single `POST .../variants/batch` body: new rows are created,
 * changed rows updated, and saved variants no longer in the editor deleted. The server applies it
 * all or nothing.
 *
 * @param {ReturnType<typeof emptyVariantRow>[]} validRows — rows to save (see getValidVariantRowsForSave)
 * @param {{
 *   keptIds?: (number | string)[] — saved variants still in the editor, valid or not
 *   serverIds?: (number | string)[] — saved variants when the editor loaded
 *   baseline?: Map<number, string> — variantUpdateFingerprint per saved variant at load
 * }} [options]
 */
export function buildVariantBatch(validRows, { keptIds = [], serverIds = [], baseline = new Map() } = {}) {
  const createRows = validRows.filter((row) => row.variantId == null)
  const updateRows = validRows.filter((row) => {
    if (row.variantId == null) return false
    if (row.hasLegacyStandardAttribute) return true
    const before = baseline.get(Number(row.variantId))
    return before == null || variantUpdateFingerprint(row) !== before
  })
  const kept = new Set(keptIds.map(Number))
  const deleteIds = serverIds.map(Number).filter((id) => Number.isFinite(id) && !kept.has(id))
  return {
    createRows,
    updateRows,
    payload: {
      create: createRows.map(buildVariantBatchCreatePayload),
      update: updateRows.map((row) => ({ id: Number(row.variantId), ...buildVariantUpdatePayload(row) })),
      delete: deleteIds,
    },
  }
}

/** True when a batch body has nothing in it. */
export function isEmptyVariantBatch(payload) {
  return !payload?.create?.length && !payload?.update?.length && !payload?.delete?.length
}
