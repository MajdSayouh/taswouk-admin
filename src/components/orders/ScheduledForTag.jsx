import { CalendarOutlined } from '@ant-design/icons'
import { Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import { formatScheduledFor } from '../../utils/scheduledOrder.js'

/**
 * «مجدول: الأحد 27/12، 14:30»; nothing on an order for now.
 * @param {{ value: string | null | undefined }} props
 */
export function ScheduledForTag({ value }) {
  const { t, i18n } = useTranslation('pages')
  const at = formatScheduledFor(value, i18n.language)
  if (!at) return null
  return (
    <Tag color="gold" icon={<CalendarOutlined />} className="!m-0">
      {t('orders.scheduledFor', { at })}
    </Tag>
  )
}
