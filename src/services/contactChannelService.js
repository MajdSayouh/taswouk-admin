/**
 * «تواصل معنا» numbers shown in the customer app — admin CRUD.
 * The app itself reads the public GET /api/contact-channels.
 */
import { apiClient } from './apiClient.js'

const ADMIN_PATH = '/api/contact-channels/admin'

/**
 * @typedef {{
 *   id: number
 *   kind: 'whatsapp' | 'phone'
 *   label_ar: string
 *   label_en: string
 *   number: string
 *   link: string
 *   sort_order: number
 *   is_active: boolean
 *   updated_at: string | null
 * }} ContactChannel
 */

/**
 * @typedef {{
 *   kind: 'whatsapp' | 'phone'
 *   label_ar: string
 *   label_en?: string
 *   number: string
 *   sort_order?: number
 *   is_active?: boolean
 * }} ContactChannelPayload
 */

/** @returns {Promise<ContactChannel[]>} */
export async function listContactChannels(options = {}) {
  const { data } = await apiClient.get(ADMIN_PATH, { signal: options.signal })
  return data
}

/** @param {ContactChannelPayload} payload @returns {Promise<ContactChannel>} */
export async function createContactChannel(payload) {
  const { data } = await apiClient.post(ADMIN_PATH, payload)
  return data
}

/** @param {number} id @param {ContactChannelPayload} payload @returns {Promise<ContactChannel>} */
export async function updateContactChannel(id, payload) {
  const { data } = await apiClient.put(`${ADMIN_PATH}/${id}`, payload)
  return data
}

/** @param {number} id */
export async function deleteContactChannel(id) {
  await apiClient.delete(`${ADMIN_PATH}/${id}`)
}
