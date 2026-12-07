// Folds the result of a category fix-up run into the import report it fixes.
// The fix-up re-sends the same sheet with only the rows rejected for a misspelt category,
// so its report covers those rows alone; the admin should keep seeing one report for the
// whole file — counts added up, fixed rows gone from the errors, any still-failing ones back.

const ADDED_COUNTS = ['updated', 'created', 'linked', 'unchanged', 'variants_updated']

/**
 * @param {Record<string, any>} report   the report on screen
 * @param {Record<string, any> | null | undefined} fixReport   the fix-up run's report
 * @param {{ categoryMap: Record<string, number>, rows: number[] }} fix   what was sent
 * @returns {Record<string, any>}
 */
export function mergeFixReport(report, fixReport, fix) {
  const sent = new Set(fix.rows)
  const fixedValues = new Set(Object.keys(fix.categoryMap))
  const fixErrors = Array.isArray(fixReport?.errors) ? fixReport.errors : []
  const errors = (Array.isArray(report?.errors) ? report.errors : [])
    .filter((error) => !sent.has(error.row))
    .concat(fixErrors)
    .sort((a, b) => a.row - b.row)

  const merged = { ...report, errors }
  for (const key of ADDED_COUNTS) {
    merged[key] = Number(report?.[key] ?? 0) + Number(fixReport?.[key] ?? 0)
  }
  // Every row sent was skipped in the first run; the fix-up run says which still are.
  merged.skipped = Math.max(
    0,
    Number(report?.skipped ?? 0) - sent.size + Number(fixReport?.skipped ?? 0),
  )
  merged.unresolved_categories = (
    Array.isArray(report?.unresolved_categories) ? report.unresolved_categories : []
  )
    .filter((group) => !fixedValues.has(group.value))
    .concat(Array.isArray(fixReport?.unresolved_categories) ? fixReport.unresolved_categories : [])
  merged.category_choices = report?.category_choices?.length
    ? report.category_choices
    : (fixReport?.category_choices ?? [])
  return merged
}
