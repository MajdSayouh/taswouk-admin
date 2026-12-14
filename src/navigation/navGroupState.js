// Which menu groups the user left open or folded, kept between visits.
import { DEFAULT_OPEN_NAV_GROUPS } from './dashboardNav.js'

export const NAV_GROUP_STATE_KEY = 'dashboard.nav.openGroups'

/** @returns {Storage | null} */
function defaultStorage() {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/**
 * Saved open/folded state by group key. Anything unreadable counts as nothing saved.
 * @param {Storage | null} [storage]
 * @returns {Record<string, boolean>}
 */
export function readNavGroupState(storage = defaultStorage()) {
  try {
    const raw = storage?.getItem(NAV_GROUP_STATE_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return Object.fromEntries(Object.entries(parsed).filter(([, v]) => typeof v === 'boolean'))
  } catch {
    return {}
  }
}

/**
 * @param {Record<string, boolean>} state
 * @param {Storage | null} [storage]
 */
export function writeNavGroupState(state, storage = defaultStorage()) {
  try {
    storage?.setItem(NAV_GROUP_STATE_KEY, JSON.stringify(state))
  } catch {
    // Private mode or a full quota: the menu still works, it just won't remember.
  }
}

/**
 * A group is open if the user left it open. With nothing saved, the group holding the
 * current page and the default groups («الطلبات والتوصيل») start open, the rest folded.
 * @param {Record<string, boolean>} state
 * @param {string} groupKey
 * @param {string | null} activeGroupKey
 */
export function isNavGroupOpen(state, groupKey, activeGroupKey) {
  const saved = state[groupKey]
  if (typeof saved === 'boolean') return saved
  return groupKey === activeGroupKey || DEFAULT_OPEN_NAV_GROUPS.has(groupKey)
}
