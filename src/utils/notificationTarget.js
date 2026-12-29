// «عند الضغط يفتح»: what a tapped notification opens in the customer app.
// The list is the server's (`notifications/targets.py`), which checks the target before sending.

export const NO_TARGET = 'none'

/** Targets that open one record, picked by name; an order is typed by its number. */
export const RECORD_TARGETS = ['product', 'store', 'category']

const SCREEN_TARGETS = [
  'offers',
  'stores',
  'restaurants',
  'pharmacies',
  'malls',
  'international',
  'wallet',
  'points',
  'referrals',
  'cart',
]

/**
 * @param {{ withOrder?: boolean }} [options] — an order opens for its own customer only, so a
 *   broadcast does not offer it
 * @returns {string[]}
 */
export function notificationTargets({ withOrder = false } = {}) {
  return [NO_TARGET, ...RECORD_TARGETS, ...(withOrder ? ['order'] : []), ...SCREEN_TARGETS, 'link']
}

/** @param {unknown} value */
export function isHttpsUrl(value) {
  const text = String(value ?? '').trim()
  if (!/^https:\/\/\S+$/i.test(text)) return false
  try {
    return Boolean(new URL(text).hostname)
  } catch {
    return false
  }
}

/**
 * The notification's `data`: the extra JSON fields, and over them the picked target. Text only, as
 * FCM takes nothing else.
 *
 * @param {{ target?: string, targetRecord?: { value: string | number } | null, targetOrderId?: number | string | null, targetUrl?: string, targetName?: string }} values — the form's
 * @param {Record<string, unknown>} [extra]
 * @returns {Record<string, unknown> | undefined}
 */
export function withNotificationTarget(values, extra) {
  const target = values?.target
  if (!target || target === NO_TARGET) return extra
  /** @type {Record<string, string>} */
  const data = { target }
  if (RECORD_TARGETS.includes(target)) data.id = String(values.targetRecord?.value ?? '')
  if (target === 'order') data.id = String(values.targetOrderId ?? '')
  if (target === 'link') {
    data.url = String(values.targetUrl ?? '').trim()
    const name = String(values.targetName ?? '').trim()
    if (name) data.name = name
  }
  return { ...extra, ...data }
}

/**
 * The category tree as picker rows, each under its section and parents: «المتاجر › المطبخ › مقالي».
 *
 * @param {unknown[]} tree
 * @param {(scope: string) => string} scopeLabel
 * @returns {{ value: string, label: string }[]}
 */
export function categoryTargetOptions(tree, scopeLabel) {
  /** @type {{ value: string, label: string }[]} */
  const rows = []
  const walk = (nodes, path) => {
    for (const node of Array.isArray(nodes) ? nodes : []) {
      const names = [...(path ?? [scopeLabel(node.scope ?? 'store')]), node.name]
      rows.push({ value: String(node.id), label: names.join(' › ') })
      walk(node.sub_categories, names)
    }
  }
  walk(tree, null)
  return rows
}
