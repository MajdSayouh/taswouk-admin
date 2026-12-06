/**
 * «مدة التحضير» مدىً من–إلى: `preparation_time` بدايته و`preparation_time_max`
 * نهايته (اختيارية؛ فارغة = مدة واحدة).
 *
 * @param {string} minInput
 * @param {string} maxInput
 * @returns {{ error: string | null, min: number | null, max: number | null }}
 *   `error` مفتاح ترجمة.
 */
export function parsePreparationRange(minInput, maxInput) {
  const toNumber = (v) => (String(v ?? '').trim() === '' ? null : Number(v))
  const valid = (n) => n == null || (Number.isInteger(n) && n >= 0 && n <= 1440)
  const min = toNumber(minInput)
  const max = toNumber(maxInput)
  if (!valid(min) || !valid(max)) {
    return { error: 'stores.validation.preparationTime', min, max }
  }
  if (max != null && min == null) {
    return { error: 'stores.validation.preparationMaxAlone', min, max }
  }
  if (max != null && max < min) {
    return { error: 'stores.validation.preparationRange', min, max }
  }
  // «من 30 إلى 30» مدة واحدة.
  return { error: null, min, max: max === min ? null : max }
}

/**
 * @param {number | null} min
 * @param {number | null} max
 * @param {(key: string, opts?: object) => string} t
 */
export function formatPreparationRange(min, max, t) {
  if (min == null) return t('shared.emDash')
  if (max == null || max === min) return t('restaurants.list.minutes', { count: min })
  return t('restaurants.list.minutesRange', { min, max })
}
