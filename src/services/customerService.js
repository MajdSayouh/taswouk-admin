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
 * POST /api/customers/{customer_id}/wallet/credit — an admin adds to the balance.
 * @param {string | number} customerId
 * @param {{ amount: number, note: string, requestId: string }} credit - the server adds one
 *   `requestId` once, however many times it is sent.
 * @returns {Promise<{ balance: number, transactionId: number }>}
 */
export async function creditCustomerWallet(customerId, { amount, note, requestId }) {
  const { data } = await apiClient.post(
    `/api/customers/${encodeURIComponent(customerId)}/wallet/credit`,
    { amount, note, request_id: requestId },
    // The dialog says what happened, and what to do about an answer that never came.
    { skipGlobalErrorMessage: true },
  )
  return { balance: Number(data.balance), transactionId: data.transaction_id }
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
