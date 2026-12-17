// Asks before leaving a form with unsaved changes (owner, 2026-12-14): another page of the dashboard
// (useBlocker — needs the data router, app/dataRouter.js) or closing / reloading the tab
// (beforeunload). The page says what counts as a change by calling markDirty from user edits only,
// so loading the record or a background refetch never does; markClean before navigating on save.
import { useCallback, useEffect, useRef } from 'react'
import { useBlocker } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { App } from 'antd'

/**
 * @param {{
 *   searchKeys?: string[] — query values that, changed on the same page, also leave what was
 *     filled in (the add-product page's `service`, owner 2026-12-17). Only from a location that
 *     has the value: arriving at one (the section step → a section) is not leaving anything.
 *   searchChangeDialog?: { title: string, content: string, okText: string } — what the dialog
 *     says for such a change; leaving the page keeps the «لديك تعديلات غير محفوظة» texts.
 * }} [options]
 */
export function useUnsavedChangesGuard({ searchKeys = [], searchChangeDialog } = {}) {
  const { t } = useTranslation('pages')
  const { modal } = App.useApp()
  const dirtyRef = useRef(false)
  // Why the last navigation was held, set where it is decided: `blocker.location` keeps the
  // router's basename (/dashboard) while useLocation() drops it, so the two cannot be compared.
  const heldForSearchRef = useRef(false)

  // Read at navigation time. Leaving the page counts; the same page with another ?query or #anchor
  // does not, except a change of one of `searchKeys`.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (!dirtyRef.current) return false
    if (currentLocation.pathname !== nextLocation.pathname) {
      heldForSearchRef.current = false
      return true
    }
    if (searchKeys.length === 0) return false
    const current = new URLSearchParams(currentLocation.search)
    const next = new URLSearchParams(nextLocation.search)
    const changed = searchKeys.some((key) => current.has(key) && current.get(key) !== next.get(key))
    if (changed) heldForSearchRef.current = true
    return changed
  })

  const searchTitle = searchChangeDialog?.title
  const searchContent = searchChangeDialog?.content
  const searchOkText = searchChangeDialog?.okText
  useEffect(() => {
    if (blocker.state !== 'blocked') return undefined
    const texts =
      heldForSearchRef.current && searchTitle
        ? { title: searchTitle, content: searchContent, okText: searchOkText, danger: false }
        : {
            title: t('products.leave.title'),
            content: t('products.leave.content'),
            okText: t('products.leave.leave'),
            danger: true,
          }
    const dialog = modal.confirm({
      title: texts.title,
      content: texts.content,
      okText: texts.okText,
      cancelText: t('products.leave.stay'),
      okButtonProps: { danger: texts.danger },
      onOk: () => blocker.proceed(),
      onCancel: () => blocker.reset(),
    })
    return () => dialog.destroy()
  }, [blocker, modal, t, searchTitle, searchContent, searchOkText])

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
