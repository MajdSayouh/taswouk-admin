/**
 * Orders ViewModel — loads orders via `orderService` (GET `/api/orders/`).
 */
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchOrdersList } from '../query/fetchers/ordersList.js'
import { queryKeys } from '../query/queryKeys.js'

// The driver confirms delivery in the delivery app, and admins get no push for
// it, so the open list polls to pick up the new status and delivery time. The answer is every order
// there is, with its lines, so not often: new orders come sooner by their own small poll
// (NewOrderAlerts), an opened order by its drawer's, and what is changed here refreshes at once.
export const ORDERS_POLL_MS = 60_000

export function useOrdersViewModel() {
  const query = useQuery({
    queryKey: queryKeys.orders.all(),
    queryFn: fetchOrdersList,
    // Skipped while a request is still running (React Query shares it) or the tab is hidden.
    refetchInterval: ORDERS_POLL_MS,
    refetchIntervalInBackground: false,
  })

  // fetchOrdersList returns { rows, lineStats }; this page only needs the rows.
  const rows = query.data?.rows
  const orders = useMemo(() => rows ?? [], [rows])

  return {
    orders,
    // A background refresh must not cover the rows while someone works on them;
    // spin only when there is nothing valid on screen.
    loading: query.isFetching && (!query.data || query.isError),
    error: query.error?.message ?? null,
    fetchOrders: query.refetch,
  }
}
