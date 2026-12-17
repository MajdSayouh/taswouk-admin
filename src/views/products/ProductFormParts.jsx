// Building blocks of the product form (owner, 2026-12-14): numbered sections with what each still
// needs, an index of them, a live preview of the product card, and the floating save bar.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircleFilled, ExclamationCircleFilled, PictureOutlined } from '@ant-design/icons'
import { AuthenticatedProductImage } from '../../components/products/AuthenticatedProductImage.jsx'
import {
  SAVE_BAR_GAP,
  discountPercent,
  productSectionId,
  saveBarFloatBox,
  scrollToProductSection,
} from './productFormSections.js'

/** ✓ / ! / «اختياري» for a section. @param {{ status: import('./productFormSections.js').SectionStatus }} props */
export function SectionStatusBadge({ status }) {
  const { t } = useTranslation('pages')
  if (status === 'ok') {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
        <CheckCircleFilled aria-hidden />
        <span className="sr-only">{t('products.form.status.ok')}</span>
      </span>
    )
  }
  if (status === 'missing' || status === 'warning') {
    return (
      <span
        className={[
          'inline-flex items-center gap-1 text-xs font-medium',
          status === 'missing' ? 'text-rose-600' : 'text-amber-600',
        ].join(' ')}
      >
        <ExclamationCircleFilled aria-hidden />
        <span>{t(`products.form.status.${status}`)}</span>
      </span>
    )
  }
  return <span className="text-xs text-slate-400">{t('products.form.status.optional')}</span>
}

/**
 * @param {{ sectionKey: string, number: number, status: import('./productFormSections.js').SectionStatus, children: import('react').ReactNode, className?: string }} props
 */
export function ProductFormSection({ sectionKey, number, status, children, className = '' }) {
  const { t } = useTranslation('pages')
  const titleId = `${productSectionId(sectionKey)}-title`
  return (
    <section
      id={productSectionId(sectionKey)}
      aria-labelledby={titleId}
      className={`scroll-mt-24 rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}
    >
      <header className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
        <span
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FF7D29]/12 text-xs font-semibold text-[#FF7D29]"
          aria-hidden
        >
          {number}
        </span>
        <h2 id={titleId} className="flex-1 text-sm font-semibold text-slate-900">
          {t(`products.form.sections.${sectionKey}`)}
        </h2>
        <SectionStatusBadge status={status} />
      </header>
      <div className="p-4">{children}</div>
    </section>
  )
}

/**
 * @param {{ sections: string[], statuses: Record<string, import('./productFormSections.js').SectionStatus>, heading?: import('react').ReactNode }} props
 */
export function ProductFormIndex({ sections, statuses, heading }) {
  const { t } = useTranslation('pages')
  return (
    <nav
      aria-label={t('products.form.indexLabel')}
      className="flex flex-wrap items-center gap-x-1 gap-y-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm"
    >
      {heading ? <span className="me-2 text-sm font-semibold text-slate-900">{heading}</span> : null}
      {sections.map((key, i) => (
        <a
          key={key}
          href={`#${productSectionId(key)}`}
          onClick={(e) => {
            e.preventDefault()
            scrollToProductSection(key)
          }}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm !text-slate-700 hover:bg-slate-50 hover:!text-slate-900"
        >
          <span className="tabular-nums text-xs text-slate-400">{i + 1}.</span>
          {t(`products.form.sections.${key}`)}
          <SectionStatusBadge status={statuses[key]} />
        </a>
      ))}
    </nav>
  )
}

/**
 * How the product will look in a list: picture, name, price and offer, updated as you type.
 * @param {{
 *   name: string,
 *   price: string,
 *   isOffer: boolean,
 *   newPrice: string,
 *   currency?: string,
 *   imageFile?: File | null,
 *   savedImage?: { productId: string | number, storagePath: string } | null,
 * }} props
 */
export function ProductPreviewCard({ name, price, isOffer, newPrice, currency, imageFile, savedImage }) {
  const { t } = useTranslation('pages')
  const fileUrl = useMemo(() => (imageFile ? URL.createObjectURL(imageFile) : null), [imageFile])
  useEffect(() => () => {
    if (fileUrl) URL.revokeObjectURL(fileUrl)
  }, [fileUrl])

  const discount = isOffer ? discountPercent(price, newPrice) : null
  const money = (v) =>
    String(v ?? '').trim() === '' ? '—' : `${Number(v).toLocaleString()}${currency ? ` ${currency}` : ''}`

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <p className="mb-2 text-xs font-medium text-slate-500">{t('products.form.preview')}</p>
      <div className="flex gap-3">
        <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-100">
          {fileUrl ? (
            <img src={fileUrl} alt="" className="h-full w-full object-cover" />
          ) : savedImage ? (
            <AuthenticatedProductImage
              productId={savedImage.productId}
              storagePath={savedImage.storagePath}
              alt=""
              width={96}
              height={96}
              className="h-full w-full object-cover [&_.ant-image-img]:object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-2xl text-slate-300" aria-hidden>
              <PictureOutlined />
            </span>
          )}
          {discount != null ? (
            <span className="absolute top-1 start-1 rounded-md bg-[#FF7D29] px-1.5 py-0.5 text-[11px] font-semibold text-white" dir="ltr">
              -{discount}%
            </span>
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-semibold text-slate-900">
            {String(name ?? '').trim() || <span className="font-normal text-slate-400">{t('products.form.previewName')}</span>}
          </p>
          {isOffer && String(newPrice ?? '').trim() !== '' ? (
            <div className="mt-1.5">
              <p className="text-base font-semibold tabular-nums text-[#FF7D29]">{money(newPrice)}</p>
              <p className="text-xs tabular-nums text-slate-400 line-through">{money(price)}</p>
            </div>
          ) : (
            <p className="mt-1.5 text-base font-semibold tabular-nums text-slate-900">{money(price)}</p>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * The form's buttons, kept in view at the bottom of the screen until the end of the form is reached.
 * One bar, moved rather than copied, so keyboard order and the submit buttons stay as they are.
 * @param {{ children: import('react').ReactNode }} props
 */
export function ProductSaveBar({ children }) {
  const slotRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const barRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const [floatBox, setFloatBox] = useState(/** @type {{ left: number, width: number } | null} */ (null))
  const [barHeight, setBarHeight] = useState(0)

  useEffect(() => {
    const slot = slotRef.current
    const bar = barRef.current
    if (!slot || !bar) return undefined
    let frame = 0
    const update = () => {
      frame = 0
      setBarHeight(bar.offsetHeight)
      const next = saveBarFloatBox(slot.getBoundingClientRect(), window.innerHeight)
      setFloatBox((prev) => (prev?.left === next?.left && prev?.width === next?.width ? prev : next))
    }
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }
    schedule()
    // Capture, so a scrolling <main> would be heard too, not only the window.
    window.addEventListener('scroll', schedule, { capture: true, passive: true })
    window.addEventListener('resize', schedule)
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null
    observer?.observe(slot)
    observer?.observe(bar)
    observer?.observe(document.body)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule, { capture: true })
      window.removeEventListener('resize', schedule)
      observer?.disconnect()
    }
  }, [])

  return (
    <div ref={slotRef} className="mt-6" style={barHeight ? { minHeight: barHeight } : undefined}>
      <div
        ref={barRef}
        data-floating={floatBox ? 'true' : undefined}
        className={[
          'z-20 flex flex-wrap items-center justify-end gap-3 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur',
          // On a phone the floating bar keeps one row: buttons marked data-save-bar-optional wait
          // for the end of the form, where the bar sits in place again.
          floatBox ? 'max-sm:[&>[data-save-bar-optional]]:hidden' : '',
        ].join(' ')}
        style={floatBox ? { position: 'fixed', bottom: SAVE_BAR_GAP, left: floatBox.left, width: floatBox.width } : undefined}
      >
        {children}
      </div>
    </div>
  )
}
