/**
 * Product options → variants, the way a merchant thinks about them.
 *
 * A phone case comes in 15 models × 5 colors at one price. Typing 75 variant cards by hand was the
 * only way before; here the merchant declares the options once (an option = a name and its values,
 * e.g. «الموديل»: iPhone 13, iPhone 14 …) and every combination becomes a variant row.
 *
 * Rows keep the editor's existing shape (`color` / `size` fields + `customAttributes`), so every
 * payload builder in productVariants.js keeps working unchanged. These functions are pure: they take
 * `{ rows, groups }` and return the next `{ rows, groups }`, never touching the server.
 *
 * @typedef {{ id: string, key: string, name: string, values: string[] }} OptionGroup
 */
import {
  arabicAttributeKeyName,
  CUSTOM_ATTRIBUTE_KEY_PATTERN,
  CUSTOM_ATTRIBUTE_PRESETS,
  customAttributeKeyForRow,
  emptyVariantRow,
  isStandardVariantValue,
  makeCustomAttributeRowKey,
  resolveCustomAttributeKey,
  variantIdentityKey,
} from './productVariants.js'

/** At most this many options per product: 3 already means hundreds of variants. */
export const MAX_OPTION_GROUPS = 3

/** Customer apps keep one selector row per option; past this many rows a product is unusable. */
export const MAX_GENERATED_VARIANTS = 500

const COLOR_NAMES = new Set(['color', 'colour', 'اللون', 'لون', 'الالوان', 'الألوان'])
const SIZE_NAMES = new Set(['size', 'المقاس', 'مقاس', 'المقاسات', 'القياس'])

/** Option names offered as one-click suggestions, most common first. */
export const OPTION_NAME_SUGGESTIONS = [
  { key: 'model', ar: 'الموديل', en: 'Model' },
  { key: 'color', ar: 'اللون', en: 'Color' },
  { key: 'size', ar: 'المقاس', en: 'Size' },
  ...CUSTOM_ATTRIBUTE_PRESETS.filter((p) => p.key !== 'model'),
]

function sameText(a, b) {
  return String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase()
}

function includesText(list, value) {
  return (Array.isArray(list) ? list : []).some((item) => sameText(item, value))
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i

function makeGroupId() {
  return `og_${Math.random().toString(36).slice(2, 11)}`
}

/**
 * Split what a merchant typed or pasted into separate values: commas (Latin or Arabic), semicolons,
 * tabs and new lines all separate, so a column copied from a spreadsheet works as well as
 * "iPhone 13، iPhone 14". Blank and repeated values (ignoring case) are dropped.
 * @param {unknown} text
 * @returns {string[]}
 */
export function splitOptionValues(text) {
  const out = []
  for (const part of String(text ?? '').split(/[,،;؛\t\r\n]+/)) {
    const value = part.trim()
    if (value && !includesText(out, value)) out.push(value)
  }
  return out
}

/**
 * The attribute key an option name is stored under. Color and size names map to the fixed `color`
 * / `size` keys the apps already understand; presets map to their canonical key; anything else is
 * used as typed, with spaces turned into underscores (the API refuses spaces in a key).
 * Returns '' for a name that can't become a key (e.g. starts with a digit).
 * @param {unknown} name
 */
export function optionKeyForName(name) {
  const raw = String(name ?? '').trim()
  if (!raw) return ''
  const lower = raw.toLowerCase()
  if (COLOR_NAMES.has(lower)) return 'color'
  if (SIZE_NAMES.has(lower)) return 'size'
  const resolved = resolveCustomAttributeKey(raw)
  if (resolved) return resolved
  const underscored = raw.replace(/[\s-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')
  return CUSTOM_ATTRIBUTE_KEY_PATTERN.test(underscored) ? underscored.toLowerCase() : ''
}

/** Display name for an option key in the current UI language. */
export function optionDisplayName(key, lang = 'ar', fallback = '') {
  const suggestion = OPTION_NAME_SUGGESTIONS.find((p) => p.key === key)
  if (suggestion) return lang === 'ar' ? suggestion.ar : suggestion.en
  return String(fallback ?? '').trim() || key
}

/** @param {ReturnType<typeof emptyVariantRow>} row @param {OptionGroup} group */
export function rowOptionValue(row, group) {
  if (group.key === 'color') return String(row?.color ?? '').trim()
  if (group.key === 'size') return String(row?.size ?? '').trim()
  const attr = (Array.isArray(row?.customAttributes) ? row.customAttributes : []).find(
    (a) => customAttributeKeyForRow(a) === group.key,
  )
  return String(attr?.value ?? '').trim()
}

/**
 * The single fake «ستاندر» variant old products carry has no real option. Once it gets a real value
 * its placeholders must go, or the customer would be asked to pick «المقاس: ستاندر». A «ستاندر» a
 * merchant picked on purpose (a real variant, "one size") is left alone.
 */
function withoutLegacyPlaceholders(row, keepKey) {
  if (!row?.hasLegacyStandardAttribute) return row
  const next = { ...row, hasLegacyStandardAttribute: false }
  if (keepKey !== 'color' && isStandardVariantValue(next.color)) next.color = ''
  if (keepKey !== 'size' && isStandardVariantValue(next.size)) next.size = ''
  return next
}

/**
 * The same row with `value` for this option. A custom option carries its key explicitly
 * (`storedAttributeKey`), so a name such as «نوع الحماية» (with a space) still saves.
 * @param {ReturnType<typeof emptyVariantRow>} row @param {OptionGroup} group @param {string} value
 */
export function withRowOptionValue(row, group, value) {
  const clean = withoutLegacyPlaceholders(row, group.key)
  if (group.key === 'color') return { ...clean, color: value }
  if (group.key === 'size') return { ...clean, size: value }
  const attrs = Array.isArray(clean.customAttributes) ? [...clean.customAttributes] : []
  const index = attrs.findIndex((a) => customAttributeKeyForRow(a) === group.key)
  if (index >= 0) {
    attrs[index] = { ...attrs[index], value }
  } else {
    attrs.push({
      key: makeCustomAttributeRowKey(),
      name: group.name,
      value,
      storedAttributeKey: group.key,
      canonicalName: group.name,
      storedKeyAr: arabicAttributeKeyName(group.key, group.name),
      storedValue: '',
      storedValueAr: '',
    })
  }
  return { ...clean, customAttributes: attrs }
}

/** The same row without this option at all. */
export function withoutRowOption(row, group) {
  if (group.key === 'color') return { ...row, color: '', storedColor: '', canonicalColor: '' }
  if (group.key === 'size') return { ...row, size: '' }
  return {
    ...row,
    customAttributes: (Array.isArray(row.customAttributes) ? row.customAttributes : []).filter(
      (a) => customAttributeKeyForRow(a) !== group.key,
    ),
  }
}

/**
 * The options already present on a product's variants, in the order they first appear. With no
 * variants yet, the product's declared colors/sizes seed the color/size options.
 * @param {ReturnType<typeof emptyVariantRow>[]} rows
 * @param {{ colors?: unknown[], sizes?: unknown[], lang?: string }} [declared]
 * @returns {OptionGroup[]}
 */
export function optionGroupsFromRows(rows, { colors = [], sizes = [], lang = 'ar' } = {}) {
  /** @type {OptionGroup[]} */
  const groups = []
  function add(key, name, value, legacy = false) {
    const text = String(value ?? '').trim()
    if (!key || !text || (legacy && isStandardVariantValue(text))) return
    let group = groups.find((g) => g.key === key)
    if (!group) {
      group = { id: makeGroupId(), key, name: optionDisplayName(key, lang, name), values: [] }
      groups.push(group)
    }
    if (!includesText(group.values, text)) group.values.push(text)
  }
  const list = Array.isArray(rows) ? rows : []
  for (const row of list) {
    const legacy = Boolean(row?.hasLegacyStandardAttribute)
    for (const attr of Array.isArray(row?.customAttributes) ? row.customAttributes : []) {
      add(customAttributeKeyForRow(attr), attr?.name, attr?.value)
    }
    add('color', '', row?.color, legacy)
    add('size', '', row?.size, legacy)
  }
  if (list.length === 0) {
    for (const value of Array.isArray(colors) ? colors : []) add('color', '', value)
    for (const value of Array.isArray(sizes) ? sizes : []) add('size', '', value)
  }
  return groups
}

/** How many variants these options make (the product of their value counts). */
export function combinationCount(groups) {
  const filled = (Array.isArray(groups) ? groups : []).filter((g) => g.values.length > 0)
  if (filled.length === 0) return 0
  return filled.reduce((total, g) => total * g.values.length, 1)
}

function cartesian(lists) {
  return lists.reduce(
    (acc, list) => acc.flatMap((prefix) => list.map((item) => [...prefix, item])),
    [[]],
  )
}

function newRow(defaults) {
  return {
    ...emptyVariantRow(),
    price: defaults?.price != null ? String(defaults.price) : '',
    stock_quantity: defaults?.stock != null ? String(defaults.stock) : '',
  }
}

/**
 * Validate a name for a new or renamed option.
 * @returns {{ key: string, error: null } | { key: '', error: 'invalidName' | 'duplicateName' | 'tooMany' }}
 */
export function checkOptionName(groups, name, { exceptId = null } = {}) {
  const key = optionKeyForName(name)
  if (!key) return { key: '', error: 'invalidName' }
  if ((groups ?? []).some((g) => g.id !== exceptId && g.key === key)) {
    return { key: '', error: 'duplicateName' }
  }
  if (exceptId == null && (groups ?? []).length >= MAX_OPTION_GROUPS) {
    return { key: '', error: 'tooMany' }
  }
  return { key, error: null }
}

/** A new, empty option. Variants change only once it gets values. */
export function addOptionGroup(state, name, lang = 'ar') {
  const { key, error } = checkOptionName(state.groups, name)
  if (error) return { ...state, error }
  const group = { id: makeGroupId(), key, name: optionDisplayName(key, lang, name), values: [] }
  return { rows: state.rows, groups: [...state.groups, group], error: null, groupId: group.id }
}

function comboText(pairs) {
  return pairs.map(([group, value]) => `${group.key}=${String(value ?? '').trim().toLowerCase()}`).join('|')
}

/**
 * The combinations of the other options that most of this option's values come in — what a new
 * value should get in a product whose variants don't cover every combination.
 *
 * A T-shirt sold in M, L, XL for each color, plus «مخصص» in «CUSTMIZED» only: a new color gets
 * M, L, XL (each comes with most colors), not «CUSTMIZED» (one color of three). Without a clear
 * majority it falls back to every combination.
 *
 * @param {any[]} rows @param {OptionGroup} group @param {OptionGroup[]} others
 * @param {Array<Array<[OptionGroup, string]>>} otherCombos
 */
function patternCombinations(rows, group, others, otherCombos) {
  const byValue = new Map()
  for (const row of Array.isArray(rows) ? rows : []) {
    const value = rowOptionValue(row, group).toLowerCase()
    if (!value) continue
    const pairs = others.map((other) => [other, rowOptionValue(row, other)])
    if (pairs.some(([, v]) => !v)) continue
    byValue.set(value, (byValue.get(value) ?? new Set()).add(comboText(pairs)))
  }
  if (byValue.size === 0) return otherCombos
  const counts = new Map()
  for (const combos of byValue.values()) {
    for (const combo of combos) counts.set(combo, (counts.get(combo) ?? 0) + 1)
  }
  const kept = otherCombos.filter((combo) => (counts.get(comboText(combo)) ?? 0) * 2 > byValue.size)
  return kept.length > 0 ? kept : otherCombos
}

/**
 * Add values to an option and create the variants they imply.
 *
 * - The first value of an option the existing variants don't have yet is given to all of them
 *   (they were that value all along, just unnamed).
 * - Every other new value gets one variant per combination of the other options' values — or,
 *   with `followPattern` (a saved product whose variants skip some combinations on purpose), per
 *   combination most existing values come in (see `patternCombinations`).
 * - A combination that already has a row is never added twice.
 *
 * @param {{ rows: any[], groups: OptionGroup[] }} state
 * @param {string} groupId
 * @param {string[]} values
 * @param {{ price?: string | number, stock?: string | number }} [defaults] — for new rows
 * @param {{ followPattern?: boolean }} [options]
 */
export function addOptionValues(state, groupId, values, defaults = {}, { followPattern = false } = {}) {
  const index = state.groups.findIndex((g) => g.id === groupId)
  if (index < 0) return { ...state, added: 0, error: null }
  const group = state.groups[index]
  const fresh = []
  for (const value of Array.isArray(values) ? values : []) {
    const text = String(value ?? '').trim()
    if (text && !includesText(group.values, text) && !includesText(fresh, text)) fresh.push(text)
  }
  if (fresh.length === 0) return { ...state, added: 0, error: null }

  const others = state.groups.filter((g, i) => i !== index && g.values.length > 0)
  const allCombos = cartesian(others.map((g) => g.values.map((v) => [g, v])))
  const otherCombos = followPattern ? patternCombinations(state.rows, group, others, allCombos) : allCombos
  const newCount =
    (group.values.length === 0 && state.rows.length > 0 ? fresh.length - 1 : fresh.length) *
    otherCombos.length
  if (state.rows.length + newCount > MAX_GENERATED_VARIANTS) {
    return { ...state, added: 0, error: 'tooManyVariants' }
  }

  let rows = [...state.rows]
  const groupValues = [...group.values]
  const known = new Set(rows.map(variantIdentityKey))
  let added = 0
  for (const value of fresh) {
    if (groupValues.length === 0 && rows.length > 0) {
      rows = rows.map((row) => (rowOptionValue(row, group) ? row : withRowOptionValue(row, group, value)))
      rows.forEach((row) => known.add(variantIdentityKey(row)))
      groupValues.push(value)
      continue
    }
    groupValues.push(value)
    for (const combo of otherCombos) {
      let row = newRow(defaults)
      for (const [other, otherValue] of combo) row = withRowOptionValue(row, other, otherValue)
      row = withRowOptionValue(row, group, value)
      const identity = variantIdentityKey(row)
      if (known.has(identity)) continue
      known.add(identity)
      rows.push(row)
      added += 1
    }
  }
  const groups = state.groups.map((g, i) => (i === index ? { ...g, values: groupValues } : g))
  return { rows, groups, added, error: null }
}

/** Rows that carry this value of this option. */
export function rowsWithOptionValue(rows, group, value) {
  return (Array.isArray(rows) ? rows : []).filter((row) => sameText(rowOptionValue(row, group), value))
}

/**
 * Remove one value of an option, and its variants.
 *
 * Removing the *last* value instead drops the option from every variant and keeps the variants:
 * deleting them all is never what "this product doesn't come in colors after all" means. The only
 * option of a product with variants can't lose its last value — a variant needs one option.
 */
export function removeOptionValue(state, groupId, value) {
  const group = state.groups.find((g) => g.id === groupId)
  if (!group) return { ...state, error: null }
  const remaining = group.values.filter((v) => !sameText(v, value))
  if (remaining.length === group.values.length) return { ...state, error: null }
  if (remaining.length === 0) return removeOptionGroup(state, groupId)
  return {
    rows: state.rows.filter((row) => !sameText(rowOptionValue(row, group), value)),
    groups: state.groups.map((g) => (g.id === groupId ? { ...g, values: remaining } : g)),
    error: null,
  }
}

/** Rows that removing this whole option would delete: all but those on its first value. */
export function rowsDroppedWithOption(rows, group) {
  if (!group || group.values.length <= 1) return []
  const first = group.values[0]
  return (Array.isArray(rows) ? rows : []).filter((row) => {
    const value = rowOptionValue(row, group)
    return value !== '' && !sameText(value, first)
  })
}

/**
 * Remove an option entirely. Variants on its first value stay (without the option); the rest go,
 * otherwise they would all collapse into duplicates of each other.
 */
export function removeOptionGroup(state, groupId) {
  const group = state.groups.find((g) => g.id === groupId)
  if (!group) return { ...state, error: null }
  const otherFilled = state.groups.some((g) => g.id !== groupId && g.values.length > 0)
  if (!otherFilled && state.rows.length > 0) return { ...state, error: 'lastOption' }
  const dropped = new Set(rowsDroppedWithOption(state.rows, group).map((row) => row.key))
  return {
    rows: state.rows.filter((row) => !dropped.has(row.key)).map((row) => withoutRowOption(row, group)),
    groups: state.groups.filter((g) => g.id !== groupId),
    error: null,
  }
}

/** Fix a value's spelling everywhere at once: the option and every variant that carries it. */
export function renameOptionValue(state, groupId, from, to) {
  const group = state.groups.find((g) => g.id === groupId)
  const next = String(to ?? '').trim()
  if (!group || !next) return { ...state, error: 'emptyValue' }
  if (sameText(from, next) && String(from).trim() === next) return { ...state, error: null }
  if (!sameText(from, next) && includesText(group.values, next)) {
    return { ...state, error: 'duplicateValue' }
  }
  return {
    rows: state.rows.map((row) =>
      sameText(rowOptionValue(row, group), from) ? withRowOptionValue(row, group, next) : row,
    ),
    groups: state.groups.map((g) =>
      g.id === groupId ? { ...g, values: g.values.map((v) => (sameText(v, from) ? next : v)) } : g,
    ),
    error: null,
  }
}

/** Rename an option (e.g. «النوع» → «الموديل»): every variant moves its value to the new name. */
export function renameOptionGroup(state, groupId, name, lang = 'ar') {
  const group = state.groups.find((g) => g.id === groupId)
  if (!group) return { ...state, error: null }
  const { key, error } = checkOptionName(state.groups, name, { exceptId: groupId })
  if (error) return { ...state, error }
  const renamed = { ...group, key, name: optionDisplayName(key, lang, name) }
  const rows = state.rows.map((row) => {
    const value = rowOptionValue(row, group)
    const stripped = withoutRowOption(row, group)
    return value ? withRowOptionValue(stripped, renamed, value) : stripped
  })
  return {
    rows,
    groups: state.groups.map((g) => (g.id === groupId ? renamed : g)),
    error: null,
  }
}

/** The product's declared `colors` / `size` lists, kept in step with its color / size options. */
export function declaredOptionsFromGroups(groups) {
  const colorGroup = (groups ?? []).find((g) => g.key === 'color')
  const sizeGroup = (groups ?? []).find((g) => g.key === 'size')
  return {
    colors: colorGroup ? [...colorGroup.values] : [],
    sizes: sizeGroup ? [...sizeGroup.values] : [],
  }
}

/**
 * Rows matching every active filter (`{ [groupId]: value }`); an empty filter shows all rows.
 * @param {any[]} rows @param {OptionGroup[]} groups @param {Record<string, string>} filters
 */
export function filterRowsByOptions(rows, groups, filters) {
  const active = Object.entries(filters ?? {}).filter(([, value]) => value)
  if (active.length === 0) return rows
  return rows.filter((row) =>
    active.every(([groupId, value]) => {
      const group = groups.find((g) => g.id === groupId)
      return !group || sameText(rowOptionValue(row, group), value)
    }),
  )
}

/**
 * Apply one bulk edit to the selected rows. `offerPrice` sets an offer (the regular price stays);
 * `clearOffer` ends it. Prices and stock are kept as strings, like the rest of the row.
 * @param {any[]} rows
 * @param {Set<string>} keys
 * @param {{ price?: number, offerPrice?: number, clearOffer?: boolean, stock?: number, status?: 'active' | 'inactive' }} change
 */
export function applyBulkChange(rows, keys, change) {
  return rows.map((row) => {
    if (!keys.has(row.key)) return row
    const next = { ...row }
    if (change.price != null) next.price = String(change.price)
    if (change.stock != null) next.stock_quantity = String(change.stock)
    if (change.offerPrice != null) {
      next.is_offer = true
      next.compare_price = String(change.offerPrice)
    }
    if (change.clearOffer) {
      next.is_offer = false
      next.compare_price = ''
    }
    if (change.status === 'inactive') next.status = 'inactive'
    if (change.status === 'active' && next.status === 'inactive') next.status = 'active'
    return next
  })
}

/** True when the row's offer price isn't below its regular price (the API refuses that). */
export function isOfferNotBelowPrice(row) {
  if (!row?.is_offer) return false
  const offer = Number(row.compare_price)
  const price = Number(row.price)
  return Number.isFinite(offer) && Number.isFinite(price) && offer > 0 && offer >= price
}

/**
 * Combinations the options imply but no row carries — e.g. ones deleted by mistake. Each is a
 * `[group, value][]` list.
 * @param {{ rows: any[], groups: OptionGroup[] }} state
 */
export function missingCombinations(state) {
  const filled = state.groups.filter((g) => g.values.length > 0)
  if (filled.length === 0) return []
  const known = new Set(state.rows.map(variantIdentityKey))
  return cartesian(filled.map((g) => g.values.map((v) => [g, v]))).filter((combo) => {
    let row = emptyVariantRow()
    for (const [group, value] of combo) row = withRowOptionValue(row, group, value)
    return !known.has(variantIdentityKey(row))
  })
}

/** Add a row for every missing combination (see missingCombinations). */
export function addMissingCombinations(state, defaults = {}) {
  const missing = missingCombinations(state)
  if (state.rows.length + missing.length > MAX_GENERATED_VARIANTS) {
    return { ...state, added: 0, error: 'tooManyVariants' }
  }
  const rows = [...state.rows]
  for (const combo of missing) {
    let row = newRow(defaults)
    for (const [group, value] of combo) row = withRowOptionValue(row, group, value)
    rows.push(row)
  }
  return { rows, groups: state.groups, added: missing.length, error: null }
}

/**
 * Rows ordered by the options' value order, first option first: all colors of one model sit
 * together however the rows were created. Rows missing a value go last for that option.
 * @param {any[]} rows @param {OptionGroup[]} groups
 */
export function sortRowsByOptions(rows, groups) {
  const filled = (groups ?? []).filter((g) => g.values.length > 0)
  if (filled.length === 0) return rows
  const rank = (row) =>
    filled.map((group) => {
      const value = rowOptionValue(row, group)
      const index = group.values.findIndex((v) => sameText(v, value))
      return index < 0 ? group.values.length : index
    })
  const ranked = rows.map((row, position) => ({ row, position, key: rank(row) }))
  ranked.sort((a, b) => {
    for (let i = 0; i < a.key.length; i++) {
      if (a.key[i] !== b.key[i]) return a.key[i] - b.key[i]
    }
    return a.position - b.position
  })
  return ranked.map((item) => item.row)
}

// ── Telling variants apart ───────────────────────────────────────────────────
//
// Staff open a product to find one variant (to stop it, change its stock …). A row reading
// "#70A8AC / 2" is not findable: the color's name, the variant's number and its picture are.

/**
 * Readable names of the colors on these rows, by color value (lower case): the name the server
 * stored next to each color code. A color added in this session has none until it is saved.
 *
 * The server's names are approximate, so two codes can get the same one (#FFECB8 and #F2D2A6 are
 * both «بيج غامق»). Such a name carries its code, «بيج غامق · #F2D2A6», or the two read the same.
 * @param {any[]} rows
 * @returns {Map<string, string>}
 */
export function colorNameMap(rows) {
  const names = new Map()
  for (const row of Array.isArray(rows) ? rows : []) {
    const name = String(row?.colorName ?? '').trim()
    if (!name) continue
    for (const value of [row?.storedColor, row?.canonicalColor, row?.color]) {
      const key = String(value ?? '').trim().toLowerCase()
      if (key && !names.has(key)) names.set(key, name)
    }
  }
  const codesByName = new Map()
  for (const [key, name] of names) {
    if (!HEX_COLOR.test(key)) continue
    const same = name.toLowerCase()
    codesByName.set(same, [...(codesByName.get(same) ?? []), key])
  }
  for (const codes of codesByName.values()) {
    if (codes.length < 2) continue
    // The code sits in its own left-to-right run (U+2066 … U+2069): in Arabic text the «#» of a
    // bare code lands on the wrong side.
    for (const code of codes) names.set(code, `${names.get(code)} · \u2066${code.toUpperCase()}\u2069`)
  }
  return names
}

/** A color as people read it: its stored name, else the value itself. */
export function colorLabel(value, names) {
  const text = String(value ?? '').trim()
  return names?.get(text.toLowerCase()) ?? text
}

/**
 * The variant's option values in order (color, size, then the other options), as people read them.
 * @param {any} row @param {Map<string, string>} [names]
 * @returns {string[]}
 */
export function rowDisplayParts(row, names) {
  const parts = []
  const color = String(row?.color ?? '').trim()
  if (color) parts.push(colorLabel(color, names))
  const size = String(row?.size ?? '').trim()
  if (size) parts.push(size)
  for (const attr of Array.isArray(row?.customAttributes) ? row.customAttributes : []) {
    const value = String(attr?.value ?? '').trim()
    if (value) parts.push(value)
  }
  return parts
}

/** "أزرق مخضر / 2" — empty when the row has no option value yet. */
export function rowDisplayName(row, names) {
  return rowDisplayParts(row, names).join(' / ')
}

function normalizeSearch(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[ً-ْ]/g, '')
}

/**
 * Rows matching what was typed in the search box: every word must appear in the variant's name,
 * color code, number (with or without «#») or SKU. Arabic letter forms (أ/ا, ة/ه, ى/ي) match each
 * other, so «ازرق» finds «أزرق».
 * @param {any[]} rows @param {string} query @param {Map<string, string>} [names]
 */
export function filterRowsByQuery(rows, query, names) {
  const words = normalizeSearch(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return rows
  return rows.filter((row) => {
    const id = row?.variantId != null ? String(row.variantId) : ''
    const haystack = normalizeSearch(
      [rowDisplayName(row, names), row?.color, row?.sku, id ? `#${id}` : ''].join(' '),
    )
    return words.every((word) => haystack.includes(word))
  })
}

/**
 * The option groups after rows were edited one by one (the cards view): a value or an option a
 * row now carries is added, nothing is removed — a value no row uses yet stays offered.
 * @param {OptionGroup[]} groups @param {any[]} rows @param {string} [lang]
 * @returns {{ groups: OptionGroup[], changed: boolean }}
 */
export function syncGroupsWithRows(groups, rows, lang = 'ar') {
  const next = (Array.isArray(groups) ? groups : []).map((g) => ({ ...g, values: [...g.values] }))
  let changed = false
  for (const derived of optionGroupsFromRows(rows, { lang })) {
    const group = next.find((g) => g.key === derived.key)
    if (!group) {
      next.push(derived)
      changed = true
      continue
    }
    for (const value of derived.values) {
      if (includesText(group.values, value)) continue
      group.values.push(value)
      changed = true
    }
  }
  return { groups: changed ? next : groups, changed }
}
