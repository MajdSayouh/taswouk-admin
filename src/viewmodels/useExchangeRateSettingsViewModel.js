import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as adminService from '../services/adminService.js'
import { queryKeys } from '../query/queryKeys.js'

export function useExchangeRateSettingsViewModel() {
  const queryClient = useQueryClient()

  const rateQuery = useQuery({
    queryKey: queryKeys.exchangeRateSettings.all(),
    queryFn: async ({ signal }) => Number((await adminService.getExchangeRateSettings({ signal }))?.exchange_rate) || null,
  })

  const updateMutation = useMutation({
    mutationFn: (payload) => adminService.updateExchangeRateSettings(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.exchangeRateSettings.all() }),
  })

  return {
    currentRate: rateQuery.data ?? null,
    loading: rateQuery.isPending,
    error: rateQuery.error?.message ?? null,
    refetch: rateQuery.refetch,
    updateMutation,
  }
}
