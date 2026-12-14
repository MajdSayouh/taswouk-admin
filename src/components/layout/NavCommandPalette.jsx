// «الانتقال إلى صفحة»: Ctrl+K / ⌘K opens a search over every page of the menu (Arabic and English
// names), arrows move, Enter opens. Mounted once in DashboardLayout, for admins and sellers alike.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Input, Modal } from 'antd'
import { SearchOutlined } from '@ant-design/icons'
import { useUiStore } from '../../store/uiStore.jsx'
import { searchNavItems } from '../../navigation/dashboardNav.js'
import { isNavPaletteShortcut } from '../../navigation/navShortcut.js'
import { useDashboardNavGroups, useNavLabels } from '../../hooks/useDashboardNav.js'

export function NavCommandPalette() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const open = useUiStore((s) => s.navPaletteOpen)
  const setOpen = useUiStore((s) => s.setNavPaletteOpen)
  const groups = useDashboardNavGroups()
  const labelsFor = useNavLabels()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef(null)
  const listRef = useRef(null)

  useEffect(() => {
    const onKeyDown = (event) => {
      if (!isNavPaletteShortcut(event)) return
      // Rich-text editors use Ctrl+K for links.
      if (event.target instanceof HTMLElement && event.target.isContentEditable) return
      event.preventDefault()
      setOpen(!open)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, setOpen])

  const results = useMemo(() => searchNavItems(groups, query, labelsFor), [groups, query, labelsFor])
  const current = results.length ? Math.min(activeIndex, results.length - 1) : -1
  const optionId = (index) => `nav-palette-option-${index}`

  useEffect(() => {
    if (current < 0) return
    listRef.current?.querySelector(`#${optionId(current)}`)?.scrollIntoView({ block: 'nearest' })
  }, [current])

  const go = (row) => {
    if (!row) return
    setOpen(false)
    navigate(row.item.to)
  }

  const onInputKeyDown = (event) => {
    if (event.key === 'ArrowDown' && results.length) {
      event.preventDefault()
      setActiveIndex((current + 1) % results.length)
    } else if (event.key === 'ArrowUp' && results.length) {
      event.preventDefault()
      setActiveIndex((current - 1 + results.length) % results.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      go(results[current])
    }
  }

  return (
    <Modal
      open={open}
      onCancel={() => setOpen(false)}
      footer={null}
      closable={false}
      width={560}
      destroyOnHidden
      afterOpenChange={(isOpen) => {
        if (isOpen) {
          inputRef.current?.focus()
        } else {
          setQuery('')
          setActiveIndex(0)
        }
      }}
      styles={{ container: { padding: 0, overflow: 'hidden' }, body: { padding: 0 } }}
      aria-label={t('nav.search.title')}
    >
      <Input
        ref={inputRef}
        size="large"
        variant="borderless"
        className="!px-4 !py-3"
        prefix={<SearchOutlined className="text-slate-400 me-1" aria-hidden />}
        placeholder={t('nav.search.placeholder')}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setActiveIndex(0)
        }}
        onKeyDown={onInputKeyDown}
        role="combobox"
        aria-expanded
        aria-controls="nav-palette-results"
        aria-activedescendant={current >= 0 ? optionId(current) : undefined}
        aria-label={t('nav.search.title')}
      />
      <div className="border-t border-slate-200">
        {results.length ? (
          <ul
            id="nav-palette-results"
            role="listbox"
            ref={listRef}
            className="m-0 max-h-[min(60vh,26rem)] list-none overflow-y-auto p-2"
          >
            {results.map((row, index) => {
              const Icon = row.item.Icon
              const active = index === current
              return (
                <li
                  key={row.item.key}
                  id={optionId(index)}
                  role="option"
                  aria-selected={active}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => go(row)}
                  className={[
                    'flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-sm',
                    active ? 'bg-[#FF7D29]/12 text-black' : 'text-slate-800',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                      active ? 'bg-[#FF7D29] text-white' : 'bg-slate-100 text-neutral-900',
                    ].join(' ')}
                    aria-hidden
                  >
                    <Icon />
                  </span>
                  <span className="flex-1 truncate">{t(row.item.labelKey)}</span>
                  {row.group.labelKey ? (
                    <span className="shrink-0 text-xs text-slate-500">{t(row.group.labelKey)}</span>
                  ) : null}
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="m-0 px-4 py-8 text-center text-sm text-slate-500">{t('nav.search.empty')}</p>
        )}
      </div>
      <div className="border-t border-slate-200 px-4 py-2 text-xs text-slate-500">{t('nav.search.hint')}</div>
    </Modal>
  )
}
