/**
 * «التجار» ViewModel — the merchants registry (data in mj-demo, through Taswouk's proxy).
 * List (filters + pagination), meta, one merchant's detail, and every write.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import * as merchantService from '../services/merchantService.js'
import { queryKeys } from '../query/queryKeys.js'
import {
  MERCHANT_DOCUMENT_KINDS,
  MERCHANT_PAYMENT_METHODS,
  MERCHANT_STATUSES,
  MERCHANT_STORE_TYPES,
  buildMerchantListParams,
  choiceLabelMap,
} from '../utils/merchants.js'

/** Choice kind → [meta key, i18n group under `merchants.`, fallback values]. */
const CHOICES = {
  status: ['statuses', 'status', MERCHANT_STATUSES],
  store_type: ['store_types', 'storeType', MERCHANT_STORE_TYPES],
  payment_method: ['payment_methods', 'paymentMethod', MERCHANT_PAYMENT_METHODS],
  document_kind: ['document_kinds', 'documentKind', MERCHANT_DOCUMENT_KINDS],
}

/** One retry for a network blip or a 5xx; none when the link is unset, the key is refused, or for 4xx. */
function retryMerchants(failureCount, error) {
  const code = error?.data?.code
  if (code === 'not_configured' || code === 'upstream_auth') return false
  if (error?.status != null && error.status < 500) return false
  return failureCount < 1
}

/**
 * The meta (cities, responsibles, upload limits) and every choice with its label: the meta's
 * Arabic label first, else the row's `*_label`, else the i18n one.
 */
export function useMerchantMeta() {
  const { t } = useTranslation('pages')
  const query = useQuery({
    queryKey: queryKeys.merchants.meta(),
    queryFn: ({ signal }) => merchantService.getMerchantMeta({ signal }),
    staleTime: 5 * 60 * 1000,
    retry: retryMerchants,
  })
  const meta = query.data ?? null

  const maps = {}
  for (const [kind, [metaKey]] of Object.entries(CHOICES)) maps[kind] = choiceLabelMap(meta?.[metaKey])

  /**
   * @param {'status' | 'store_type' | 'payment_method' | 'document_kind'} kind
   * @param {string | null | undefined} value
   * @param {string} [rowLabel]
   */
  function label(kind, value, rowLabel) {
    if (value == null || value === '') return t('merchants.unset')
    const group = CHOICES[kind][1]
    return maps[kind][value] || rowLabel || t(`merchants.${group}.${value}`, { defaultValue: String(value) })
  }

  /** @param {'status' | 'store_type' | 'payment_method' | 'document_kind'} kind */
  function options(kind) {
    const [metaKey, , fallback] = CHOICES[kind]
    const fromMeta = Array.isArray(meta?.[metaKey]) ? meta[metaKey].filter((o) => o && o.value !== '') : []
    const values = fromMeta.length ? fromMeta.map((o) => String(o.value)) : fallback
    return values.map((value) => ({ value, label: label(kind, value) }))
  }

  return {
    meta,
    label,
    options,
    cities: Array.isArray(meta?.cities) ? meta.cities.filter(Boolean) : [],
    responsibles: Array.isArray(meta?.responsibles) ? meta.responsibles.filter(Boolean) : [],
    loading: query.isLoading,
    error: query.error ?? null,
  }
}

/**
 * @param {{ q?: string, status?: string, store_type?: string, city?: string, responsible?: string, page?: number, page_size?: number }} filters
 */
export function useMerchantsList(filters) {
  const params = buildMerchantListParams(filters)
  const query = useQuery({
    queryKey: queryKeys.merchants.list(params),
    queryFn: ({ signal }) => merchantService.getMerchants(params, { signal }),
    placeholderData: keepPreviousData,
    retry: retryMerchants,
  })
  return {
    data: query.data ?? null,
    items: query.data?.items ?? [],
    count: query.data?.count ?? 0,
    statusCounts: query.data?.statusCounts ?? {},
    loading: query.isLoading,
    fetching: query.isFetching,
    error: query.error ?? null,
    refetch: query.refetch,
  }
}

/** @param {number | string | null | undefined} id */
export function useMerchantDetail(id) {
  const query = useQuery({
    queryKey: queryKeys.merchants.detail(id),
    queryFn: ({ signal }) => merchantService.getMerchant(id, { signal }),
    enabled: id != null && id !== '',
    retry: retryMerchants,
  })
  return {
    merchant: query.data ?? null,
    loading: query.isLoading,
    fetching: query.isFetching,
    error: query.error ?? null,
    refetch: query.refetch,
  }
}

/** Every write answers the merchant detail: keep it, and refresh the list and the meta (cities, responsibles). */
export function useMerchantMutations() {
  const queryClient = useQueryClient()

  function afterWrite(merchant) {
    if (merchant?.id != null) queryClient.setQueryData(queryKeys.merchants.detail(merchant.id), merchant)
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: ['merchants', 'list'] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.merchants.meta() }),
    ])
  }

  const createMutation = useMutation({
    mutationFn: (payload) => merchantService.createMerchant(payload),
    onSuccess: (merchant) => afterWrite(merchant),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => merchantService.updateMerchant(id, payload),
    onSuccess: (merchant) => afterWrite(merchant),
  })

  const contactMutation = useMutation({
    mutationFn: ({ id, payload }) => merchantService.addMerchantContact(id, payload),
    onSuccess: (merchant) => afterWrite(merchant),
  })

  const uploadMutation = useMutation({
    mutationFn: ({ id, payload }) => merchantService.uploadMerchantDocument(id, payload),
    onSuccess: (_doc, { id }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.merchants.detail(id) }),
        queryClient.invalidateQueries({ queryKey: ['merchants', 'list'] }),
      ]),
  })

  const downloadMutation = useMutation({
    mutationFn: ({ id, doc }) => merchantService.downloadMerchantDocument(id, doc),
  })

  return { createMutation, updateMutation, contactMutation, uploadMutation, downloadMutation }
}
