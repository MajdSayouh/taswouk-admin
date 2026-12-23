/**
 * A form the server's record filled, when a fresh copy of the record arrives (a refetch on window
 * focus, or after another card of the page saved): what the user changed stays as typed, and the rest
 * follows the server.
 * @template {Record<string, unknown>} F
 * @param {F} typed — the form as it stands
 * @param {F | null} loaded — what the record last filled it with; null = nothing yet
 * @param {F} fresh — what the new copy would fill it with
 * @returns {F}
 */
export function mergeServerForm(typed, loaded, fresh) {
  if (!loaded) return fresh
  return /** @type {F} */ (
    Object.fromEntries(
      Object.entries(fresh).map(([key, value]) => [key, Object.is(typed[key], loaded[key]) ? value : typed[key]]),
    )
  )
}
