// Shared by the sidebar, the mobile menu and the Ctrl+K page search.
import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../store/authStore.js'
import { getDashboardNavGroups } from '../navigation/dashboardNav.js'
import { useFeatures } from './useFeatures.js'
import { usePendingOrdersCount } from '../viewmodels/usePendingOrdersViewModel.js'
import { useModerationPendingCount } from '../viewmodels/useProductModerationViewModel.js'
import { useNewProductRequestsCount } from '../viewmodels/useProductRequestsViewModel.js'
import { usePendingExternalInvoicesCount } from '../viewmodels/useExternalInvoicesViewModel.js'

/** The menu groups for the signed-in user. */
export function useDashboardNavGroups() {
  const user = useAuthStore((s) => s.user)
  const { features } = useFeatures()
  const mallCutover = features.mall_cutover
  return useMemo(() => getDashboardNavGroups(user, { mallCutover }), [user, mallCutover])
}

/** A page's name in Arabic and English, so either finds it whatever the UI language. */
export function useNavLabels() {
  const { i18n } = useTranslation()
  const tAr = useMemo(() => i18n.getFixedT('ar', 'common'), [i18n])
  const tEn = useMemo(() => i18n.getFixedT('en', 'common'), [i18n])
  return useCallback((labelKey) => [tAr(labelKey), tEn(labelKey)], [tAr, tEn])
}

/**
 * Badge counts by item key. Same React Query queries as the item badges, so no extra requests;
 * the admin-only ones only run when the menu has their item.
 * @param {Set<string>} itemKeys
 * @returns {Record<string, number>}
 */
export function useNavBadgeCounts(itemKeys) {
  const orders = usePendingOrdersCount()
  const moderation = useModerationPendingCount({ enabled: itemKeys.has('moderation') })
  const externalInvoices = usePendingExternalInvoicesCount({ enabled: itemKeys.has('externalInvoices') })
  const productRequests = useNewProductRequestsCount({ enabled: itemKeys.has('productRequests') })
  return { orders, moderation, externalInvoices, productRequests }
}
