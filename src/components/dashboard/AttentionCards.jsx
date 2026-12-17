// «بحاجة لانتباهك»: what is waiting on the admin (or seller) now, each card opening exactly the
// list it counts. A card with nothing waiting turns grey with a check.
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Skeleton } from 'antd'
import {
  CarOutlined,
  CheckCircleOutlined,
  FileDoneOutlined,
  LeftOutlined,
  RightOutlined,
  SafetyCertificateOutlined,
  ShoppingOutlined,
} from '@ant-design/icons'

const ICONS = {
  pendingOrders: ShoppingOutlined,
  awaitingDriver: CarOutlined,
  moderation: SafetyCertificateOutlined,
  externalInvoices: FileDoneOutlined,
}

/** @param {{ cards: import('../../views/dashboard/dashboardHome.js').AttentionCard[] }} props */
export function AttentionCards({ cards }) {
  const { t, i18n } = useTranslation('pages')
  const Arrow = i18n.language?.startsWith('ar') ? LeftOutlined : RightOutlined

  return (
    <section aria-labelledby="dashboard-attention-title">
      <h2 id="dashboard-attention-title" className="mb-3 text-sm font-semibold text-slate-800">
        {t('dashboard.attention.title')}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = ICONS[card.key]
          const active = !card.loading && card.count > 0
          const label = t(`dashboard.attention.${card.key}`)
          return (
            <Link
              key={card.key}
              to={card.to}
              aria-label={t('dashboard.attention.open', { label, count: card.count })}
              className={[
                'group flex items-center gap-4 rounded-xl border p-4 shadow-sm transition-colors',
                'outline-none focus-visible:ring-2 focus-visible:ring-[#FF7D29]/35',
                active
                  ? 'border-[#FF7D29]/40 bg-white hover:border-[#FF7D29] hover:bg-orange-50/60'
                  : 'border-slate-200 bg-slate-50 hover:bg-white',
              ].join(' ')}
            >
              <span
                className={[
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl',
                  active ? 'bg-orange-100 text-[#FF7D29]' : 'bg-slate-100 text-slate-400',
                ].join(' ')}
                aria-hidden
              >
                <Icon />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-slate-700">{label}</span>
                {card.loading ? (
                  <Skeleton.Input active size="small" className="!mt-1 !h-8 !w-16 !min-w-0" />
                ) : active ? (
                  <span className="block text-3xl font-semibold leading-tight tabular-nums text-slate-900">
                    {card.count.toLocaleString()}
                  </span>
                ) : (
                  <span className="mt-1 inline-flex items-center gap-1.5 text-sm text-slate-500">
                    <CheckCircleOutlined className="text-emerald-600" aria-hidden />
                    {t('dashboard.attention.none')}
                  </span>
                )}
              </span>
              <Arrow
                className="shrink-0 text-slate-400 transition-colors group-hover:text-[#FF7D29]"
                aria-hidden
              />
            </Link>
          )
        })}
      </div>
    </section>
  )
}
