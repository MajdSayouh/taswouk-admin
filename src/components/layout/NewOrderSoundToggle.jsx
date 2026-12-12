// Turns the new-order ring on or off for this browser: customer service keeps it on, staff
// who do not answer orders can silence it. Turning it on plays the ring once, which also
// lets the browser play it later, and asks once to show system notifications.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MutedOutlined, SoundOutlined } from '@ant-design/icons'
import { isRingEnabled, setRingEnabled } from '../../utils/newOrderAlert.js'
import { playOrderRing, unlockOrderRing } from '../../utils/orderRing.js'
import { useCanSeePendingOrders } from '../../viewmodels/usePendingOrdersViewModel.js'

export function NewOrderSoundToggle() {
  const { t } = useTranslation()
  const canSee = useCanSeePendingOrders()
  const [enabled, setEnabled] = useState(() => isRingEnabled())

  if (!canSee) return null

  function toggle() {
    const next = !enabled
    setRingEnabled(next)
    setEnabled(next)
    if (!next) return
    unlockOrderRing()
    // resume() settles a moment after the click; ring once it has.
    window.setTimeout(() => playOrderRing(1), 120)
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      void Notification.requestPermission().catch(() => undefined)
    }
  }

  const label = enabled ? t('newOrders.soundOn') : t('newOrders.soundOff')
  return (
    <button
      type="button"
      onClick={toggle}
      title={label}
      aria-pressed={enabled}
      className={[
        'inline-flex h-9 w-9 items-center justify-center rounded-full border bg-white transition-colors',
        enabled
          ? 'border-[#FF7D29]/40 text-[#c2410c] hover:border-[#FF7D29]'
          : 'border-slate-200 text-slate-400 hover:text-slate-700 hover:border-slate-300',
      ].join(' ')}
    >
      <span className="sr-only">{label}</span>
      {enabled ? <SoundOutlined /> : <MutedOutlined />}
    </button>
  )
}
