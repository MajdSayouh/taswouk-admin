// What tells one variant from another at a glance: its picture, its readable name and its number.
// Shared by the variants table and the cards view so both show a variant the same way.
import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Tag } from 'antd'
import { PictureOutlined } from '@ant-design/icons'
import { ProductTableThumbnail } from './ProductTableThumbnail.jsx'
import { rowDisplayName } from '../../utils/variantBuilder.js'

const HEX = /^#[0-9a-f]{6}$/i

function FileThumb({ file, size }) {
  const url = useMemo(() => URL.createObjectURL(file), [file])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return (
    <img
      src={url}
      alt=""
      width={size}
      height={size}
      className="h-full w-full rounded object-cover"
    />
  )
}

/**
 * The variant's first picture; with none, its color as a swatch, else an empty frame.
 * @param {{ row: any, productId?: string | number | null, size?: number, onClick?: () => void, title?: string }} props
 */
export function VariantThumb({ row, productId = null, size = 44, onClick, title }) {
  const saved = Array.isArray(row?.existingImages) ? row.existingImages : []
  const added = Array.isArray(row?.imageFiles) ? row.imageFiles : []
  const total = saved.length + added.length
  const color = String(row?.color ?? '').trim()
  const box = 'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-50'

  let content
  if (saved.length > 0 && productId) {
    content = (
      <ProductTableThumbnail
        storagePath={saved[0].path}
        productId={productId}
        size={size}
        className="!border-0"
      />
    )
  } else if (added.length > 0) {
    content = <FileThumb file={added[0]} size={size} />
  } else if (HEX.test(color)) {
    content = <span className="h-full w-full" style={{ backgroundColor: color }} aria-hidden />
  } else {
    content = <PictureOutlined className="text-base text-slate-300" aria-hidden />
  }

  const inner = (
    <>
      {content}
      {total > 1 ? (
        <span className="absolute bottom-0 end-0 rounded-tl bg-black/60 px-1 text-[10px] leading-4 text-white">
          {total}
        </span>
      ) : null}
    </>
  )
  const style = { width: size, height: size }
  return onClick ? (
    <button type="button" className={`${box} cursor-pointer hover:ring-2 hover:ring-orange-200`} style={style} onClick={onClick} title={title} aria-label={title}>
      {inner}
    </button>
  ) : (
    <span className={box} style={style}>
      {inner}
    </span>
  )
}

/**
 * Picture + name + number + state of one variant.
 * @param {{
 *   row: any
 *   names: Map<string, string>
 *   productId?: string | number | null
 *   duplicate?: boolean
 *   onThumbClick?: () => void
 *   thumbTitle?: string
 *   size?: number
 * }} props
 */
export function VariantIdentity({ row, names, productId = null, duplicate = false, onThumbClick, thumbTitle, size = 44 }) {
  const { t } = useTranslation('pages')
  const name = rowDisplayName(row, names)
  const color = String(row?.color ?? '').trim()
  // A named color shows its code too — unless the name already carries it (two codes, one name).
  const colorName = names?.get(color.toLowerCase()) ?? ''
  const showCode = HEX.test(color) && colorName !== '' && !colorName.includes(color.toUpperCase())
  const soldOut = row?.status === 'out_of_stock' && !(Number(row?.stock_quantity) > 0)
  const stopped = row?.status === 'inactive'
  const sku = String(row?.sku ?? '').trim()

  return (
    <span className="inline-flex min-w-0 items-center gap-2.5">
      <VariantThumb row={row} productId={productId} size={size} onClick={onThumbClick} title={thumbTitle} />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className={`truncate text-sm font-semibold ${stopped ? 'text-slate-400 line-through decoration-slate-300' : 'text-slate-900'}`}>
          {name || <span className="font-normal text-amber-600">{t('products.builder.noName')}</span>}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
          {row?.variantId != null ? (
            <span className="font-mono" dir="ltr">#{row.variantId}</span>
          ) : (
            <Tag color="green" className="!m-0 !text-[11px] !leading-4">{t('products.builder.newTag')}</Tag>
          )}
          {showCode ? <span className="font-mono" dir="ltr">{color.toUpperCase()}</span> : null}
          {sku ? <span dir="ltr">SKU {sku}</span> : null}
          {duplicate ? <Tag color="red" className="!m-0 !text-[11px] !leading-4">{t('products.builder.duplicateTag')}</Tag> : null}
          {soldOut ? <Tag color="orange" className="!m-0 !text-[11px] !leading-4">{t('products.builder.soldOut')}</Tag> : null}
          {stopped ? <Tag className="!m-0 !text-[11px] !leading-4">{t('products.builder.stoppedTag')}</Tag> : null}
        </span>
      </span>
    </span>
  )
}
