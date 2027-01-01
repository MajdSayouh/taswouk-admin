// The dashboard menu, shared by Sidebar (desktop) and MobileNav (drawer): group headings that fold,
// a page search for admins, and an icon-only rail when the sidebar is collapsed.
import { useEffect, useId, useMemo, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Badge, Input, Tooltip } from 'antd'
import { DownOutlined, SearchOutlined } from '@ant-design/icons'
import { useUiStore } from '../../store/uiStore.jsx'
import {
  filterNavGroups,
  findActiveGroupKey,
  groupBadgeCount,
  isNavActive,
  searchNavItems,
} from '../../navigation/dashboardNav.js'
import { isNavGroupOpen } from '../../navigation/navGroupState.js'
import { navShortcutLabel } from '../../navigation/navShortcut.js'
import { useDashboardNavGroups, useNavBadgeCounts, useNavLabels } from '../../hooks/useDashboardNav.js'
import { ModerationNavBadge } from './ModerationNavBadge.jsx'
import { ExternalInvoicesNavBadge } from './ExternalInvoicesNavBadge.jsx'
import { OrdersNavBadge } from './OrdersNavBadge.jsx'
import { ProductRequestsNavBadge } from './ProductRequestsNavBadge.jsx'

const ITEM_BADGES = {
  orders: OrdersNavBadge,
  moderation: ModerationNavBadge,
  externalInvoices: ExternalInvoicesNavBadge,
  productRequests: ProductRequestsNavBadge,
}

const navLinkClass = (active) =>
  [
    'dashboard-nav-link group flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-sm no-underline outline-none transition-colors duration-150',
    '!text-black hover:!text-black visited:!text-black active:!text-black',
    'focus-visible:ring-2 focus-visible:ring-[#FF7D29]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-white',
    active
      ? 'bg-[#FF7D29]/12 font-semibold shadow-sm ring-1 ring-[#FF7D29]/35'
      : 'hover:bg-slate-50',
  ].join(' ')

const navIconWrapClass = (active) =>
  [
    'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[1.05rem] transition-colors',
    active ? 'bg-[#FF7D29] text-white shadow-sm' : 'bg-slate-100 text-neutral-900 group-hover:bg-slate-200/90',
  ].join(' ')

// `!`: Ant Design's unlayered button styles otherwise win over Tailwind's font size and colour.
const groupHeadingClass = 'px-2.5 pt-4 pb-1 !text-[11px] font-semibold tracking-wide !text-slate-500'

/**
 * @param {{
 *   collapsed?: boolean,
 *   showSearch?: boolean,
 *   showShortcutHint?: boolean,
 *   onNavigate?: () => void,
 *   className?: string,
 * }} props
 */
export function DashboardNavList({
  collapsed = false,
  showSearch = false,
  showShortcutHint = false,
  onNavigate,
  className = '',
}) {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const groups = useDashboardNavGroups()
  const labelsFor = useNavLabels()
  const navGroupState = useUiStore((s) => s.navGroupState)
  const setNavGroupOpen = useUiStore((s) => s.setNavGroupOpen)
  const setNavPaletteOpen = useUiStore((s) => s.setNavPaletteOpen)
  const [query, setQuery] = useState('')
  const idPrefix = useId()

  const itemKeys = useMemo(
    () => new Set(groups.flatMap((g) => g.items.map((item) => item.key))),
    [groups],
  )
  const badgeCounts = useNavBadgeCounts(itemKeys)
  const activeGroupKey = findActiveGroupKey(groups, location.pathname)
  // Only groups with a heading fold (not the dashboard row, nor the seller's one-group menu).
  const activeFoldingGroupKey =
    groups.find((g) => g.key === activeGroupKey && g.labelKey)?.key ?? null

  // Landing on a page opens its group, and it stays open after moving on.
  useEffect(() => {
    if (activeFoldingGroupKey) setNavGroupOpen(activeFoldingGroupKey, true)
  }, [activeFoldingGroupKey, setNavGroupOpen])

  const searching = showSearch && !collapsed && query.trim() !== ''
  const visibleGroups = searching ? filterNavGroups(groups, query, labelsFor) : groups
  const tooltipPlacement = i18n.language?.startsWith('ar') ? 'left' : 'right'

  const goToFirstMatch = () => {
    const [first] = searchNavItems(groups, query, labelsFor)
    if (!first) return
    setQuery('')
    navigate(first.item.to)
    onNavigate?.()
  }

  const renderItem = (item) => {
    const Icon = item.Icon
    const active = isNavActive(location.pathname, item.to, item.match)
    const label = t(item.labelKey)

    if (collapsed) {
      return (
        <Tooltip key={item.key} title={label} placement={tooltipPlacement}>
          <NavLink
            to={item.to}
            end={item.match === 'exact'}
            className={navLinkClass(active)}
            aria-label={label}
            onClick={onNavigate}
          >
            <span className={navIconWrapClass(active)} aria-hidden>
              <Icon />
            </span>
          </NavLink>
        </Tooltip>
      )
    }

    const ItemBadge = ITEM_BADGES[item.key]
    return (
      <NavLink
        key={item.key}
        to={item.to}
        end={item.match === 'exact'}
        className={navLinkClass(active)}
        onClick={() => {
          setQuery('')
          onNavigate?.()
        }}
      >
        <span className={navIconWrapClass(active)} aria-hidden>
          <Icon />
        </span>
        <span className="truncate leading-snug !text-black flex items-center gap-1.5">
          {label}
          {ItemBadge ? <ItemBadge /> : null}
        </span>
      </NavLink>
    )
  }

  const renderGroup = (group, index) => {
    const listId = `${idPrefix}-${group.key}`

    if (collapsed) {
      return (
        <div key={group.key} className="space-y-0.5">
          {index > 0 ? <div role="separator" className="mx-2 my-2 border-t border-slate-200" /> : null}
          {group.items.map(renderItem)}
        </div>
      )
    }

    if (!group.labelKey) {
      return (
        <div key={group.key} className="space-y-0.5">
          {group.items.map(renderItem)}
        </div>
      )
    }

    const label = t(group.labelKey)

    if (searching) {
      return (
        <div key={group.key} className="space-y-0.5">
          <div className={groupHeadingClass}>{label}</div>
          {group.items.map(renderItem)}
        </div>
      )
    }

    const open = isNavGroupOpen(navGroupState, group.key, activeGroupKey)
    const foldedCount = open ? 0 : groupBadgeCount(group, badgeCounts)

    return (
      <div key={group.key}>
        <button
          type="button"
          onClick={() => setNavGroupOpen(group.key, !open)}
          aria-expanded={open}
          aria-controls={listId}
          className={[
            groupHeadingClass,
            'flex w-full items-center gap-2 rounded-lg outline-none transition-colors hover:!text-slate-800',
            'focus-visible:ring-2 focus-visible:ring-[#FF7D29]/35',
          ].join(' ')}
        >
          <span className="flex-1 truncate text-start">{label}</span>
          {foldedCount > 0 ? (
            <Badge
              count={foldedCount}
              overflowCount={99}
              size="small"
              title={t('nav.groups.badgeTitle', { count: foldedCount })}
            />
          ) : null}
          <DownOutlined
            className={['text-[10px] transition-transform duration-150', open ? 'rotate-180' : ''].join(' ')}
            aria-hidden
          />
        </button>
        {open ? (
          <div id={listId} className="mt-0.5 space-y-0.5">
            {group.items.map(renderItem)}
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <>
      {showSearch && !collapsed ? (
        <div className="px-3 pt-3">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                goToFirstMatch()
              } else if (e.key === 'Escape') {
                setQuery('')
              }
            }}
            allowClear
            prefix={<SearchOutlined className="text-slate-400" aria-hidden />}
            suffix={
              showShortcutHint && !query ? (
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 text-[10px] text-slate-500">
                  {navShortcutLabel()}
                </kbd>
              ) : null
            }
            placeholder={t('nav.search.placeholder')}
            aria-label={t('nav.search.placeholder')}
          />
        </div>
      ) : null}
      {showSearch && collapsed ? (
        <div className="px-3 pt-3">
          <Tooltip title={`${t('nav.search.open')} (${navShortcutLabel()})`} placement={tooltipPlacement}>
            <button
              type="button"
              onClick={() => setNavPaletteOpen(true)}
              aria-label={t('nav.search.open')}
              className={[navLinkClass(false), 'w-full'].join(' ')}
            >
              <span className={navIconWrapClass(false)} aria-hidden>
                <SearchOutlined />
              </span>
            </button>
          </Tooltip>
        </div>
      ) : null}
      <nav className={className}>
        {visibleGroups.map(renderGroup)}
        {searching && visibleGroups.length === 0 ? (
          <p className="px-2.5 py-6 text-center text-sm text-slate-500">{t('nav.search.empty')}</p>
        ) : null}
      </nav>
    </>
  )
}
