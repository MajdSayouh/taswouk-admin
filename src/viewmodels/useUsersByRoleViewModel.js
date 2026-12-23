/**
 * Users-by-role ViewModel — one server page of a role's accounts, searched on the server.
 *
 * Backs the Users > Customers/Sellers/Delivery/Admins sidebar tabs:
 * `GET /api/accounts/admin/users/role/{role}?page&limit&search` → `{ users, count, … }`, where
 * `count` is every account that matches.
 */
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import * as adminService from '../services/adminService.js'
import { queryKeys } from '../query/queryKeys.js'
import { userListParams } from '../utils/userDirectory.js'

export const DEFAULT_USERS_PAGE_SIZE = 50
const SEARCH_DELAY_MS = 400

/**
 * @param {'ADMIN' | 'CUSTOMER' | 'SELLER' | 'DELIVERY'} role
 * @param {{ pageSize?: number }} [options]
 */
export function useUsersByRoleViewModel(role, options = {}) {
  const pageSize = options.pageSize ?? DEFAULT_USERS_PAGE_SIZE
  const [page, setPage] = useState(1)
  const [searchText, setSearchText] = useState('')
  const [search, setSearch] = useState('')

  useEffect(() => {
    const term = searchText.trim()
    if (term === search) return undefined
    const timer = setTimeout(() => {
      setSearch(term)
      setPage(1)
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [searchText, search])

  const params = userListParams({ page, pageSize, search })
  const listQuery = useQuery({
    queryKey: queryKeys.adminUsers.byRole(role, params),
    queryFn: async ({ signal }) => {
      const raw = await adminService.listAdminUsersByRole(role, { signal, params })
      const items = (Array.isArray(raw?.users) ? raw.users : []).map((u) => ({ ...u, role: u?.role || role }))
      return { items, total: typeof raw?.count === 'number' ? raw.count : items.length }
    },
    placeholderData: (prev) => prev, // keep previous page's rows visible while the next loads
  })

  return {
    users: listQuery.data?.items ?? [],
    total: listQuery.data?.total ?? 0,
    page,
    pageSize,
    setPage,
    searchText,
    setSearchText,
    searching: search !== '',
    loading: listQuery.isFetching,
    error: listQuery.error?.message ?? null,
    refetch: listQuery.refetch,
  }
}
