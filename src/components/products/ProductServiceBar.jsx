// The section a product form is in (owner, 2026-12-17), in that section's colors: on the add page
// with «تغيير القسم» when the section may change, on the edit page read-only (from the product's
// store). Colors, icons and names: constants/services.js.
import { Breadcrumb } from 'antd'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '../ui/Button.jsx'
import { productsListPath } from '../../constants/services.js'

/**
 * @param {{
 *   service: import('../../constants/services.js').ProductService
 *   mode?: 'create' | 'edit'
 *   onChange?: () => void — shown as «تغيير القسم» when given
 * }} props
 */
export function ProductServiceBar({ service, mode = 'create', onChange }) {
  const { t } = useTranslation('pages')
  const { Icon } = service
  return (
    <div
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-4 py-3"
      style={{ backgroundColor: service.bg, borderColor: `${service.dot}80` }}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white" aria-hidden="true">
        <Icon style={{ color: service.dot }} />
      </span>
      <p className="text-sm text-slate-700">
        {t(mode === 'edit' ? 'services.bar.editing' : 'services.bar.adding')}{' '}
        <strong className="font-semibold text-slate-900">{t(`${service.i18n}.name`)}</strong>
      </p>
      {onChange ? (
        <Button type="button" variant="secondary" className="ms-auto" onClick={onChange}>
          {t('services.bar.change')}
        </Button>
      ) : null}
    </div>
  )
}

/**
 * المنتجات ‹ مطعم ‹ إضافة (in English: Products › Restaurant › Add). The arrow points the way the
 * page reads; it sits in an LTR span so the browser does not mirror it back.
 * @param {{ service: import('../../constants/services.js').ProductService }} props
 */
export function ProductServiceBreadcrumb({ service }) {
  const { t, i18n } = useTranslation('pages')
  return (
    <Breadcrumb
      separator={<span dir="ltr">{i18n.dir() === 'rtl' ? '‹' : '›'}</span>}
      items={[
        { title: <Link to="/products">{t('services.breadcrumb.products')}</Link> },
        { title: <Link to={productsListPath({ service: service.key })}>{t(`${service.i18n}.name`)}</Link> },
        { title: t('services.breadcrumb.add') },
      ]}
    />
  )
}
