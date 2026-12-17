import * as storeService from '../../services/storeService.js'
import { mapStoreFromApi } from '../../models/Store.js'
import { queryKeys } from '../queryKeys.js'

/**
 * The one query behind `queryKeys.stores.all()`: every store, as `mapStoreFromApi` models.
 *
 * React Query keeps one cache entry per key, and seven screens read this one. Five cached
 * models under it and the two product pages cached the raw API rows, so each screen got
 * whatever shape the last one had left, for as long as it stayed fresh (two minutes). Coming
 * from the dashboard or the products list, «إنشاء منتج» read `store_type` from models that
 * call it `storeType`, found nothing, and offered a pharmacy every section's categories
 * (store 289, 2026-12-17). Every screen spreads this object, so the key keeps one shape.
 *
 * Add screen-specific options (`enabled`, …) after the spread.
 */
export function storesListQuery() {
  return {
    queryKey: queryKeys.stores.all(),
    queryFn: async ({ signal }) => {
      const list = await storeService.listStores({ signal })
      return Array.isArray(list) ? list.map(mapStoreFromApi) : []
    },
  }
}
