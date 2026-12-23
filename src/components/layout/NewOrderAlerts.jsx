// «طلب جديد» for customer service (owner, 2026-12-12): when an order is placed, every open
// dashboard tab shows a toast, one tab rings, and a hidden tab also raises a system
// notification and puts the count in its title. Renders nothing itself.
import { useCallback, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { App, Button } from 'antd'
import { ShoppingOutlined } from '@ant-design/icons'
import { queryKeys } from '../../query/queryKeys.js'
import { usePendingOrders } from '../../viewmodels/usePendingOrdersViewModel.js'
import {
  claimRing,
  hasMoreNew,
  isRingEnabled,
  orderLine,
  ordersSince,
  readRungAt,
  writeRungAt,
} from '../../utils/newOrderAlert.js'
import { playOrderRing, unlockOrderRing } from '../../utils/orderRing.js'

const TOAST_KEY = 'taswouk-new-orders'
const TOAST_LINES = 3

function showSystemNotification(title, body, onClick) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  try {
    const n = new Notification(title, {
      body,
      tag: TOAST_KEY,
      renotify: true,
      icon: `${import.meta.env.BASE_URL}favicon.svg`,
    })
    n.onclick = () => {
      window.focus()
      onClick()
      n.close()
    }
  } catch {
    // Mobile Chrome allows page notifications only through a service worker.
  }
}

export function NewOrderAlerts() {
  const { t, i18n } = useTranslation()
  const { notification } = App.useApp()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data } = usePendingOrders()

  /** Newest order this tab has shown; null until the first answer. */
  const seenRef = useRef(/** @type {number | null} */ (null))
  /** Orders in the open toast, newest first. */
  const shownRef = useRef(/** @type {ReturnType<typeof ordersSince>} */ ([]))
  /** The page title before the count was put in front of it. */
  const baseTitleRef = useRef(/** @type {string | null} */ (null))

  const restoreTitle = useCallback(() => {
    if (baseTitleRef.current == null) return
    document.title = baseTitleRef.current
    baseTitleRef.current = null
  }, [])

  const openOrders = useCallback(() => {
    notification.destroy(TOAST_KEY)
    shownRef.current = []
    restoreTitle()
    navigate('/orders')
  }, [navigate, notification, restoreTitle])

  // Browsers play sound only after the page has been clicked or typed in.
  useEffect(() => {
    window.addEventListener('pointerdown', unlockOrderRing, true)
    window.addEventListener('keydown', unlockOrderRing, true)
    return () => {
      window.removeEventListener('pointerdown', unlockOrderRing, true)
      window.removeEventListener('keydown', unlockOrderRing, true)
    }
  }, [])

  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) restoreTitle()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      restoreTitle()
    }
  }, [restoreTitle])

  useEffect(() => {
    if (!data) return

    if (seenRef.current == null) {
      const rung = readRungAt()
      if (rung == null) {
        // First visit from this browser: what is pending now is not news.
        const baseline = data.newestAt ?? 0
        writeRungAt(baseline)
        seenRef.current = baseline
        return
      }
      // Orders placed since the last ring, e.g. overnight, are still news.
      seenRef.current = rung
    }

    const fresh = ordersSince(data.latest, seenRef.current)
    if (!fresh.length) return
    const newest = fresh[0].createdAt
    seenRef.current = newest

    const already = new Set(shownRef.current.map((o) => o.number))
    const shown = [...fresh.filter((o) => !already.has(o.number)), ...shownRef.current]
    shownRef.current = shown
    const more = hasMoreNew(fresh, data)

    const title =
      shown.length === 1
        ? t('newOrders.toastTitleOne', { number: shown[0].number })
        : t('newOrders.toastTitleMany', { count: shown.length })
    const lines = shown.slice(0, TOAST_LINES).map(orderLine)
    const hiddenCount = shown.length - lines.length

    notification.open({
      key: TOAST_KEY,
      className: 'dashboard-fcm-push-notification',
      icon: <ShoppingOutlined style={{ color: '#c2410c', fontSize: 22 }} />,
      title,
      description: (
        <div className="space-y-0.5">
          {lines.map((line) => (
            <div key={line}>{line}</div>
          ))}
          {hiddenCount > 0 || more ? (
            <div className="text-slate-500">{t('newOrders.andMore')}</div>
          ) : null}
        </div>
      ),
      actions: (
        <Button type="primary" size="small" onClick={openOrders}>
          {t('newOrders.open')}
        </Button>
      ),
      placement: i18n.language?.startsWith('ar') ? 'topLeft' : 'topRight',
      duration: 0,
      onClose: () => {
        shownRef.current = []
      },
    })

    // The list page polls on its own; a new order should not wait for it. In a hidden tab the whole
    // list is only marked out of date: returning to the tab loads it.
    void queryClient.invalidateQueries({
      queryKey: queryKeys.orders.all(),
      exact: true,
      refetchType: document.hidden ? 'none' : 'active',
    })

    if (claimRing(newest)) {
      if (isRingEnabled()) playOrderRing()
      if (document.hidden) showSystemNotification(title, lines.join('\n'), openOrders)
    }

    if (document.hidden) {
      if (baseTitleRef.current == null) baseTitleRef.current = document.title
      document.title = `${t('newOrders.titleFlash', { count: shown.length })} — ${baseTitleRef.current}`
    }
  }, [data, i18n.language, notification, openOrders, queryClient, t])

  return null
}
