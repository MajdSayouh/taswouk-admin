/**
 * «تواصل معنا» numbers ViewModel — list + create / update / delete.
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import * as contactChannelService from '../services/contactChannelService.js'
import { queryKeys } from '../query/queryKeys.js'

// Returned so a mutation stays pending until the list has refetched: a toggle
// that settled first would snap back to the old value for a moment.
function invalidate(queryClient) {
  return queryClient.invalidateQueries({ queryKey: queryKeys.contactChannels.all() })
}

export function useContactChannelsViewModel() {
  const queryClient = useQueryClient()

  const listQuery = useQuery({
    queryKey: queryKeys.contactChannels.all(),
    queryFn: ({ signal }) => contactChannelService.listContactChannels({ signal }),
    select: (data) => (Array.isArray(data) ? data : []),
  })

  const createMutation = useMutation({
    mutationFn: (payload) => contactChannelService.createContactChannel(payload),
    onSuccess: () => invalidate(queryClient),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => contactChannelService.updateContactChannel(id, payload),
    onSuccess: () => invalidate(queryClient),
  })

  const deleteMutation = useMutation({
    mutationFn: (id) => contactChannelService.deleteContactChannel(id),
    onSuccess: () => invalidate(queryClient),
  })

  return {
    channels: listQuery.data ?? [],
    loading: listQuery.isFetching,
    error: listQuery.error?.message ?? null,
    refetch: listQuery.refetch,
    createMutation,
    updateMutation,
    deleteMutation,
  }
}
