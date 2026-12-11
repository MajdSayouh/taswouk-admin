/** Admin: the referral (invite link) program — settings and every invite. Backend: referrals/api.py */
import { apiClient } from './apiClient.js'

/**
 * @typedef {{
 *   referral_enabled: boolean
 *   referral_reward_amount: number
 *   referral_min_spend: number
 *   referral_claim_days: number
 * }} ReferralSettings
 */

/** GET /api/referrals/admin/settings */
export async function getReferralSettings(options = {}) {
  const { data } = await apiClient.get('/api/referrals/admin/settings', { signal: options.signal })
  return data
}

/**
 * PUT /api/referrals/admin/settings — applies to new invites only.
 * @param {ReferralSettings} payload
 */
export async function updateReferralSettings(payload) {
  const { data } = await apiClient.put('/api/referrals/admin/settings', payload)
  return data
}

/**
 * GET /api/referrals/admin/list
 * @param {{ status?: string; search?: string; page?: number; page_size?: number; include_unverified?: boolean; unearned?: boolean }} params
 */
export async function getReferrals(params, options = {}) {
  const clean = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null),
  )
  const { data } = await apiClient.get('/api/referrals/admin/list', { params: clean, signal: options.signal })
  return {
    count: Number(data?.count ?? 0),
    page: Number(data?.page ?? 1),
    pageSize: Number(data?.page_size ?? 50),
    items: Array.isArray(data?.results) ? data.results : [],
    summary: data?.summary ?? null,
  }
}

/** POST /api/referrals/admin/{id}/cancel — only a pending invite. */
export async function cancelReferral(id, note = '') {
  const { data } = await apiClient.post(`/api/referrals/admin/${id}/cancel`, { note })
  return data
}

/**
 * POST /api/referrals/admin/{id}/revoke — a reward whose friend has not bought
 * the threshold with their own money (`can_revoke`). The wallet is debited as
 * far as its balance allows and the invite returns to pending.
 */
export async function revokeReferral(id, note = '') {
  const { data } = await apiClient.post(`/api/referrals/admin/${id}/revoke`, { note })
  return data
}
