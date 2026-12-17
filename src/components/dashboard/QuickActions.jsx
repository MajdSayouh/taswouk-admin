// «إجراءات سريعة»: the dashboard's shortcuts, each shown only to whom its page already allows.
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ContactsOutlined, NotificationOutlined, PlusOutlined } from '@ant-design/icons'

const ICONS = {
  newProduct: PlusOutlined,
  newStore: PlusOutlined,
  newCoupon: PlusOutlined,
  sendNotification: NotificationOutlined,
  merchants: ContactsOutlined,
}

/** @param {{ actions: { key: string, to: string }[] }} props */
export function QuickActions({ actions }) {
  const { t } = useTranslation('pages')
  return (
    <section aria-labelledby="dashboard-quick-title">
      <h2 id="dashboard-quick-title" className="mb-3 text-sm font-semibold text-slate-800">
        {t('dashboard.quick.title')}
      </h2>
      <div className="flex flex-wrap gap-2">
        {actions.map(({ key, to }) => {
          const Icon = ICONS[key]
          return (
            <Link
              key={key}
              to={to}
              className={[
                'inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 shadow-sm transition-colors',
                'hover:border-[#FF7D29] hover:text-[#FF7D29] outline-none focus-visible:ring-2 focus-visible:ring-[#FF7D29]/35',
              ].join(' ')}
            >
              <Icon className="text-[#FF7D29]" aria-hidden />
              {t(`dashboard.quick.${key}`)}
            </Link>
          )
        })}
      </div>
    </section>
  )
}
