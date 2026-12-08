import { useTranslation } from 'react-i18next'
import { cancellationReasons } from '../../utils/cancellationReason.js'

/**
 * «سبب الإلغاء» (customer, admin or seller) under a row's status in the orders list: cut to two lines, whole in the
 * hover title and in the order detail. Nothing when the customer gave no reason.
 *
 * @param {{ order: Parameters<typeof cancellationReasons>[0] }} props
 */
export function CancellationReasonText({ order }) {
  const { t } = useTranslation('pages')
  const text = cancellationReasons(order)
    .map(({ reason, sellers }) => (sellers.length ? `${sellers.join('، ')}: ${reason}` : reason))
    .join(' · ')
  if (!text) return null
  return (
    <div
      className="mt-1 max-w-[200px] line-clamp-2 break-words text-xs text-slate-500"
      title={`${t('orders.cancellationReason')}: ${text}`}
      dir="auto"
    >
      {text}
    </div>
  )
}
