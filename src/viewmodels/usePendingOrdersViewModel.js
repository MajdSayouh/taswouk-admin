/**
 * Orders still «قيد الانتظار» (GET /api/pending-orders): the orders-link badge
 * and the new-order ring read the same query, so it is fetched once per tab.
 */
import { useQuery } from '@tanstack/react-query'
import { getPendingOrders } from '../services/pendingOrdersService.js'
import { queryKeys } from '../query/queryKeys.js'
import { useAuthStore, isAdminRole } from '../store/authStore.js'
import {
  NEW_ORDERS_LIST_LIMIT,
  NEW_ORDERS_POLL_MS,
  normalizePendingOrders,
} from '../utils/newOrderAlert.js'

/** The endpoint is admin-only; anyone else does not ask. */
export function useCanSeePendingOrders() {
  const token = useAuthStore((s) => s.token)
  const user = useAuthStore((s) => s.user)
  return Boolean(token && user && isAdminRole(user.role))
}

export function usePendingOrders() {
  const enabled = useCanSeePendingOrders()
  return useQuery({
    queryKey: queryKeys.orders.pending(),
    queryFn: ({ signal }) => getPendingOrders({ limit: NEW_ORDERS_LIST_LIMIT, signal }),
    select: normalizePendingOrders,
    enabled,
    staleTime: NEW_ORDERS_POLL_MS / 2,
    refetchInterval: NEW_ORDERS_POLL_MS,
    // The point is to ring while staff work in another tab or window.
    refetchIntervalInBackground: true,
  })
}

export function usePendingOrdersCount() {
  return usePendingOrders().data?.count ?? 0
}
