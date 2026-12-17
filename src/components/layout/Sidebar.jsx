// View component: sidebar navigation for the admin shell (hidden below md — use MobileNav).
import { useAuthStore, isAdminRole } from '../../store/authStore.js'
import { useUiStore } from '../../store/uiStore.jsx'
import { DashboardNavList } from './DashboardNavList.jsx'

export function Sidebar() {
  const user = useAuthStore((s) => s.user)
  const sidebarOpen = useUiStore((s) => s.sidebarOpen)
  // Collapsed: icon-only rail, a thin line between groups and the page name on hover.
  const collapsed = !sidebarOpen
  // Sellers have a short menu, so only admins get the search field (Ctrl+K works for everyone).
  const showSearch = Boolean(user && isAdminRole(user.role))

  return (
    <aside
      className={[
        'hidden md:flex md:flex-col shrink-0 bg-white border-e border-slate-200 transition-[width] duration-150',
        collapsed ? 'w-[4.5rem]' : 'w-[17rem]',
      ].join(' ')}
    >
      <div className="h-16 flex items-center px-5 border-b border-slate-200 bg-white overflow-hidden">
        {/* text-base, not text-lg: the full name only just fits 17rem at 18px, and wider system fonts would clip it. */}
        <span className={['font-semibold tracking-tight text-black whitespace-nowrap', collapsed ? 'text-lg' : 'text-base'].join(' ')}>
          {collapsed ? 'T' : (
            <>
              Taswouk <span className="text-[#FF7D29]">Order Management</span>
            </>
          )}
        </span>
      </div>
      <DashboardNavList
        collapsed={collapsed}
        showSearch={showSearch}
        showShortcutHint
        className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 space-y-0.5"
      />
    </aside>
  )
}
