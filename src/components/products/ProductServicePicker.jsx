// Add product, first step (owner, 2026-12-17: «اختار القسم أول»): the section, so the store list
// and the categories after it are that section's only. Colors, icons and names: constants/services.js.
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { OTHER_STORES_SERVICE } from '../../constants/services.js'

/**
 * @param {{
 *   cards: { service: import('../../constants/services.js').ProductService, storeCount: number }[]
 *   otherCount: number — stores outside the four sections, reached by a link under the cards
 *   hrefFor: (serviceKey: string) => string
 * }} props
 */
export function ProductServicePicker({ cards, otherCount, hrefFor }) {
  const { t } = useTranslation('pages')
  return (
    <section
      aria-labelledby="product-service-step-title"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <h2 id="product-service-step-title" className="text-lg font-semibold text-slate-900">
        {t('services.step.title')}
      </h2>
      <p className="mt-1 text-sm text-slate-500">{t('services.step.hint')}</p>
      <ul className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ service, storeCount }) => (
          <li key={service.key}>
            <ServiceCard service={service} storeCount={storeCount} href={hrefFor(service.key)} />
          </li>
        ))}
      </ul>
      {otherCount > 0 ? (
        <p className="mt-5 text-sm">
          <Link
            to={hrefFor(OTHER_STORES_SERVICE.key)}
            className="font-medium !text-slate-600 underline underline-offset-4 decoration-slate-300 hover:!text-[#FF7D29] hover:decoration-[#FF7D29]"
          >
            {t('services.otherStoresLink', { count: otherCount })}
          </Link>
        </p>
      ) : null}
    </section>
  )
}

/**
 * @param {{
 *   service: import('../../constants/services.js').ProductService
 *   storeCount: number
 *   href: string
 * }} props
 */
function ServiceCard({ service, storeCount, href }) {
  const { t } = useTranslation('pages')
  const { Icon } = service
  const empty = storeCount === 0
  const body = (
    <>
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-sm" aria-hidden="true">
        <Icon className="text-2xl" style={{ color: service.dot }} />
      </span>
      <span className="mt-4 block text-base font-semibold text-slate-900">{t(`${service.i18n}.name`)}</span>
      <span className="mt-1 block text-sm leading-relaxed text-slate-600">{t(`${service.i18n}.description`)}</span>
      <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-xs font-medium text-slate-700">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: service.dot }} aria-hidden="true" />
        {empty ? t('services.noStoresYet') : t('services.storesCount', { count: storeCount })}
      </span>
    </>
  )
  const base = 'flex h-full flex-col items-start rounded-xl border-2 p-5 text-start transition-colors'
  // A section with no store yet stays on screen, disabled, so the four are always where expected.
  if (empty) {
    return (
      <div aria-disabled="true" className={`${base} cursor-not-allowed border-slate-200 bg-slate-50 opacity-60`}>
        {body}
      </div>
    )
  }
  // The background inline: antd's unlayered `a { background-color: transparent }` beats Tailwind's
  // layered utilities on a link.
  return (
    <Link
      to={href}
      style={{ backgroundColor: service.bg, '--service-dot': service.dot }}
      className={`${base} border-transparent hover:border-[var(--service-dot)] focus-visible:border-[var(--service-dot)] focus-visible:outline-none`}
    >
      {body}
    </Link>
  )
}
