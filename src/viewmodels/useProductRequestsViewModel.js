/** «مطالبة بالمنتج» ViewModel. Admin only, as the API is. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../query/queryKeys.js'
import { listProductRequests, setProductRequestStatus } from '../services/productRequestService.js'

/** @param {{ status?: string, search?: string, page: number, pageSize: number }} filters */
export function useProductRequests(filters) {
  return useQuery({
    queryKey: queryKeys.productRequests.list(filters),
    queryFn: ({ signal }) => listProductRequests(filters, { signal }),
    placeholderData: keepPreviousData,
    refetchOnMount: 'always',
  })
}

export function useSetProductRequestStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: setProductRequestStatus,
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.productRequests.root }),
  })
}

/** How many wait for an answer: the menu's badge. @param {{ enabled?: boolean }} [options] */
export function useNewProductRequestsCount(options = {}) {
  const query = useQuery({
    queryKey: queryKeys.productRequests.newCount(),
    queryFn: ({ signal }) => listProductRequests({ status: 'new', pageSize: 1 }, { signal }),
    enabled: options.enabled !== false,
    staleTime: 60_000,
    refetchInterval: 120_000,
  })
  return query.data?.newCount ?? 0
}
