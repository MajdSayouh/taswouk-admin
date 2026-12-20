/** Admin: what people open and press in the app. Backend: usage/api.py */
import { apiClient } from './apiClient.js'
import { mapUsageReport } from '../utils/usageReport.js'

/**
 * GET /api/usage/admin/report
 * @param {ReturnType<typeof import('../utils/usageReport.js').usageReportParams>} params
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function getUsageReport(params, options = {}) {
  const { data } = await apiClient.get('/api/usage/admin/report', { params, signal: options.signal })
  return mapUsageReport(data)
}
