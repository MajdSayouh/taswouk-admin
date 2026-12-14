// Slide-out navigation for viewports where the sidebar is hidden (see Sidebar: md:flex).
// Same menu as the sidebar (DashboardNavList); it slides in from the side the sidebar sits on.
import { useState } from 'react'
import { Drawer, Segmented } from 'antd'
import { MenuOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { useAuthStore, isAdminRole } from '../../store/authStore.js'
import { DashboardNavList } from './DashboardNavList.jsx'

export function MobileNav() {
  const [open, setOpen] = useState(false)
  const user = useAuthStore((s) => s.user)
  const { t, i18n: i18nInstance } = useTranslation()
  const langValue = i18nInstance.language?.startsWith('ar') ? 'ar' : 'en'
  const showSearch = Boolean(user && isAdminRole(user.role))

  return (
    <>
      <button
        type="button"
        className="md:hidden inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="dashboard-mobile-nav"
      >
        <MenuOutlined />
        {t('mobile.menu')}
      </button>

      <Drawer
        title={
          <div className="flex flex-col gap-2 pe-6">
            <span className="font-medium">{t('mobile.navigation')}</span>
            <Segmented
              size="small"
              block
              value={langValue}
              options={[
                { label: t('topbar.langArabic'), value: 'ar' },
                { label: t('topbar.langEnglish'), value: 'en' },
              ]}
              onChange={(v) => void i18nInstance.changeLanguage(v)}
            />
          </div>
        }
        placement={langValue === 'ar' ? 'right' : 'left'}
        open={open}
        onClose={() => setOpen(false)}
        width={280}
        id="dashboard-mobile-nav"
        styles={{ body: { padding: 0 } }}
      >
        <DashboardNavList
          showSearch={showSearch}
          onNavigate={() => setOpen(false)}
          className="flex flex-col gap-0.5 px-3 py-3"
        />
      </Drawer>
    </>
  )
}
