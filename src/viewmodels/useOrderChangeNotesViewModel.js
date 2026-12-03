/**
 * «تغييرات الطلب» ViewModel — an order's change notes and the table of every note
 * (`orderChangeNoteService`, /api/order-change-notes). Admin only, as the API is.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../query/queryKeys.js'
import {
  addOrderChangeNote,
  getOrderChangeNoteStores,
  getOrderChangeNotes,
  listOrderChangeNotes,
} from '../services/orderChangeNoteService.js'

/** @param {number | null | undefined} orderId — a store row id */
export function useOrderChangeNotes(orderId, options = {}) {
  return useQuery({
    queryKey: queryKeys.orderChangeNotes.order(orderId),
    queryFn: ({ signal }) => getOrderChangeNotes(orderId, { signal }),
    enabled: options.enabled !== false && orderId != null,
    retry: false,
  })
}

/** @param {number} orderId */
export function useAddOrderChangeNote(orderId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload) => addOrderChangeNote(orderId, payload),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.orderChangeNotes.root }),
  })
}

/**
 * @param {{ dateFrom: string | null, dateTo: string | null, storeId: number | null, page: number, perPage: number }} filters
 */
export function useOrderChangeNotesTable(filters) {
  const notes = useQuery({
    queryKey: queryKeys.orderChangeNotes.list(filters),
    queryFn: ({ signal }) => listOrderChangeNotes(filters, { signal }),
    placeholderData: keepPreviousData,
  })
  const stores = useQuery({
    queryKey: queryKeys.orderChangeNotes.stores(),
    queryFn: ({ signal }) => getOrderChangeNoteStores({ signal }),
    staleTime: 5 * 60_000,
  })
  return {
    rows: notes.data?.items ?? [],
    count: notes.data?.count ?? 0,
    loading: notes.isFetching,
    error: notes.isError ? (notes.error?.message ?? '') : null,
    refetch: notes.refetch,
    stores: stores.data ?? [],
    storesLoading: stores.isLoading,
  }
}
