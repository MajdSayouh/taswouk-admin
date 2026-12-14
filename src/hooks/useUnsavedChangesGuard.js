// Asks before leaving a form with unsaved changes (owner, 2026-12-14): another page of the dashboard
// (useBlocker — needs the data router, app/dataRouter.js) or closing / reloading the tab
// (beforeunload). The page says what counts as a change by calling markDirty from user edits only,
// so loading the record or a background refetch never does; markClean before navigating on save.
import { useCallback, useEffect, useRef } from 'react'
import { useBlocker } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { App } from 'antd'

export function useUnsavedChangesGuard() {
  const { t } = useTranslation('pages')
  const { modal } = App.useApp()
  const dirtyRef = useRef(false)

  // Read at navigation time. Only leaving the page counts: the same page with another ?query or
  // #anchor is not leaving it.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirtyRef.current && currentLocation.pathname !== nextLocation.pathname,
  )

  useEffect(() => {
    if (blocker.state !== 'blocked') return undefined
    const dialog = modal.confirm({
      title: t('products.leave.title'),
      content: t('products.leave.content'),
      okText: t('products.leave.leave'),
      cancelText: t('products.leave.stay'),
      okButtonProps: { danger: true },
      onOk: () => blocker.proceed(),
      onCancel: () => blocker.reset(),
    })
    return () => dialog.destroy()
  }, [blocker, modal, t])

  useEffect(() => {
    const onBeforeUnload = (event) => {
      if (!dirtyRef.current) return
      event.preventDefault()
      // Older browsers need returnValue set; they show their own text, not ours.
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  const markDirty = useCallback(() => {
    dirtyRef.current = true
  }, [])
  const markClean = useCallback(() => {
    dirtyRef.current = false
  }, [])

  return { markDirty, markClean, dirtyRef }
}
