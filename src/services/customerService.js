/** Admin only: one customer's details, orders and the stores they ordered from; the active ones. */
import { apiClient } from './apiClient.js'
import { mapCustomerProfile } from '../utils/customerProfile.js'
import { mapCustomerWallet } from '../utils/customerWallet.js'
import { mapActiveCustomers } from '../utils/activeCustomers.js'
import { mapSignupCodes } from '../utils/signupCodes.js'

/**
 * GET /api/customers/{customer_id}
 * @param {string | number} customerId
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function getCustomerProfile(customerId, options = {}) {
  const { data } = await apiClient.get(`/api/customers/${encodeURIComponent(customerId)}`, {
    signal: options.signal,
  })
  return mapCustomerProfile(data)
}

/**
 * GET /api/customers/{customer_id}/wallet — «رصيد العميل»: the balance, where each part of it came
 * from, and the wallet's entries.
 * @param {string | number} customerId
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function getCustomerWallet(customerId, options = {}) {
  const { data } = await apiClient.get(`/api/customers/${encodeURIComponent(customerId)}/wallet`, {
    signal: options.signal,
  })
  return mapCustomerWallet(data)
}

/**
 * GET /api/customers/active — who bought at least once in the last `days` days.
 * @param {ReturnType<typeof import('../utils/activeCustomers.js').activeCustomersParams>} params
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function getActiveCustomers(params, options = {}) {
  const { data } = await apiClient.get('/api/customers/active', { params, signal: options.signal })
  return mapActiveCustomers(data)
}

/**
 * GET /api/accounts/admin/signup-codes — signups that never finished their SMS code.
 * @param {ReturnType<typeof import('../utils/signupCodes.js').signupCodesParams>} params
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function getSignupCodes(params, options = {}) {
  const { data } = await apiClient.get('/api/accounts/admin/signup-codes', { params, signal: options.signal })
  return mapSignupCodes(data)
}
