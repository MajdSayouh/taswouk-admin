import { Tag, Tooltip } from 'antd'
import { useTranslation } from 'react-i18next'

/**
 * «بلا نسبة التطبيق» on a product whose price carries no subscription fee, with the reason on hover.
 * Nothing when the fee applies, or when the viewer is not told (anyone but the admin).
 * @param {{ reason: 'product' | 'category' | 'store' | null | undefined, className?: string }} props
 */
export function FeeExemptTag({ reason, className = '' }) {
  const { t } = useTranslation('pages')
  if (!reason) return null
  return (
    <Tooltip title={t(`feeExempt.reason.${reason}`)}>
      <Tag color="green" className={`!me-0 whitespace-nowrap ${className}`}>
        {t('feeExempt.tag')}
      </Tag>
    </Tooltip>
  )
}
