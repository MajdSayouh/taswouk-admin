// The variants as one card each — the editor's original layout, kept next to the table for staff who
// work variant by variant. Every card leads with the variant's picture, name and number.
import { useTranslation } from 'react-i18next'
import { AutoComplete, InputNumber, Popconfirm, Select, Switch } from 'antd'
import { DeleteOutlined } from '@ant-design/icons'
import { Button } from '../ui/Button.jsx'
import { PRODUCT_SIZE_OPTIONS } from '../../views/products/ProductEditorForm.jsx'
import {
  CUSTOM_ATTRIBUTE_PRESETS,
  VARIANT_STATUS_VALUES,
  emptyCustomAttribute,
  resolveCustomAttributeKey,
} from '../../utils/productVariants.js'
import { colorLabel } from '../../utils/variantBuilder.js'
import { VariantIdentity } from './VariantIdentity.jsx'
import { VariantRowImagesField } from './VariantRowImagesField.jsx'

const HEX = /^#[0-9a-f]{6}$/i

function numberOrNull(value) {
  if (value === '' || value == null) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/**
 * @param {{
 *   rows: any[]
 *   names: Map<string, string>
 *   duplicateKeys: Set<string>
 *   productId?: string | number | null
 *   colorValues: string[]
 *   sizeValues: string[]
 *   statusSavingKeys: Set<string>
 *   removingImageId?: string | number | null
 *   onUpdateRow: (key: string, patch: Record<string, unknown>) => void
 *   onRemoveRow: (key: string) => void
 *   onStatusChange: (key: string, status: 'active' | 'inactive') => void
 *   onOptionsTouched: () => void
 *   onRemoveExistingImage: (row: any, image: { id: string | number, path: string }) => void
 * }} props
 */
export function ProductVariantCards({
  rows,
  names,
  duplicateKeys,
  productId = null,
  colorValues,
  sizeValues,
  statusSavingKeys,
  removingImageId = null,
  onUpdateRow,
  onRemoveRow,
  onStatusChange,
  onOptionsTouched,
  onRemoveExistingImage,
}) {
  const { t, i18n } = useTranslation('pages')
  const isAr = String(i18n.resolvedLanguage || i18n.language || 'ar').startsWith('ar')
  const presetOptions = CUSTOM_ATTRIBUTE_PRESETS.map((p) => ({
    value: isAr ? p.ar : p.en,
    label: `${p.ar} / ${p.en}`,
  }))
  const colorOptions = colorValues.map((value) => ({
    value,
    label: (
      <span className="inline-flex items-center gap-2">
        {HEX.test(value) ? (
          <span className="inline-block h-4 w-4 shrink-0 rounded border border-slate-300" style={{ backgroundColor: value }} aria-hidden />
        ) : null}
        {colorLabel(value, names)}
        {HEX.test(value) && names.has(value.toLowerCase()) && !names.get(value.toLowerCase()).includes(value.toUpperCase()) ? (
          <span className="font-mono text-[11px] text-slate-400" dir="ltr">{value}</span>
        ) : null}
      </span>
    ),
  }))
  const sizeOptions = sizeValues.length > 0 ? sizeValues.map((s) => ({ value: s, label: s })) : PRODUCT_SIZE_OPTIONS

  function updateAttribute(row, attrKey, patch) {
    onUpdateRow(row.key, {
      customAttributes: (row.customAttributes || []).map((a) => (a.key === attrKey ? { ...a, ...patch } : a)),
    })
  }

  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.key} className={`rounded-lg border bg-white p-3 shadow-sm ${row.variantId == null ? 'border-emerald-200' : 'border-slate-200'}`}>
          <div className="mb-3 flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
            <VariantIdentity row={row} names={names} productId={productId} duplicate={duplicateKeys.has(row.key)} size={52} />
            <Popconfirm
              title={t('products.builder.removeRowConfirm')}
              description={row.variantId != null ? t('products.builder.removeOnSave') : undefined}
              okText={t('products.builder.confirmOk')}
              cancelText={t('products.builder.confirmCancel')}
              okButtonProps={{ danger: true }}
              onConfirm={() => onRemoveRow(row.key)}
            >
              <Button type="button" variant="ghost" className="!shrink-0 !px-2 !py-1 !text-xs !text-rose-600 hover:!bg-rose-50">
                <DeleteOutlined className="me-1" />
                {t('products.variants.inlineRemove')}
              </Button>
            </Popconfirm>
          </div>

          <div className="flex flex-wrap items-end gap-x-3 gap-y-3">
            <div className="min-w-[200px] flex-1 basis-[200px]">
              <label className="mb-1 block text-xs font-medium text-slate-600">{t('products.variants.color')}</label>
              <AutoComplete
                className="w-full"
                options={colorOptions}
                placeholder={t('products.variants.inlineColorPh')}
                allowClear
                value={row.color || undefined}
                onChange={(v) => onUpdateRow(row.key, { color: v != null ? String(v) : '' })}
                onSelect={onOptionsTouched}
                onBlur={onOptionsTouched}
              />
            </div>
            <div className="w-[130px] shrink-0">
              <label className="mb-1 block text-xs font-medium text-slate-600">{t('products.variants.size')}</label>
              <AutoComplete
                allowClear
                className="w-full"
                placeholder={t('products.variants.sizePh')}
                options={sizeOptions}
                filterOption={(input, option) => String(option?.value ?? '').toLowerCase().includes(input.toLowerCase())}
                value={row.size || undefined}
                onChange={(v) => onUpdateRow(row.key, { size: v != null ? String(v) : '' })}
                onSelect={onOptionsTouched}
                onBlur={onOptionsTouched}
              />
            </div>
            <div className="w-[120px] shrink-0">
              <label className="mb-1 block text-xs font-medium text-slate-600">{t('products.variants.price')} *</label>
              <InputNumber
                min={0.01}
                step={0.01}
                className="w-full"
                value={numberOrNull(row.price)}
                onChange={(v) => onUpdateRow(row.key, { price: v != null ? String(v) : '' })}
              />
            </div>
            <div className="w-[140px] shrink-0">
              <label className="mb-1 block text-xs font-medium text-slate-600">{t('products.variants.sku')}</label>
              <input
                type="text"
                className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm"
                value={row.sku}
                onChange={(e) => onUpdateRow(row.key, { sku: e.target.value })}
              />
            </div>
            <div className="w-[110px] shrink-0">
              <label className="mb-1 block text-xs font-medium text-slate-600">{t('products.variants.stock')}</label>
              <InputNumber
                min={0}
                step={1}
                precision={0}
                className="w-full"
                value={numberOrNull(row.stock_quantity)}
                onChange={(v) => onUpdateRow(row.key, { stock_quantity: v != null ? String(v) : '' })}
              />
            </div>
            <div className="w-[150px] shrink-0">
              <label className="mb-1 block text-xs font-medium text-slate-600">{t('products.variants.status')}</label>
              <Select
                className="w-full"
                value={row.status}
                loading={statusSavingKeys.has(row.key)}
                disabled={statusSavingKeys.has(row.key)}
                onChange={(v) => onStatusChange(row.key, v)}
                // out_of_stock follows the stock (0 → «نفد») — shown when current, never picked.
                options={VARIANT_STATUS_VALUES.filter((s) => s !== 'out_of_stock' || row.status === 'out_of_stock').map((s) => ({
                  value: s,
                  disabled: s === 'out_of_stock',
                  label:
                    s === 'active'
                      ? t('products.variants.statusActive')
                      : s === 'out_of_stock'
                        ? t('products.variants.statusOutOfStock')
                        : t('products.variants.statusInactive'),
                }))}
              />
            </div>
            <label className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap pb-1 text-sm text-slate-700">
              <Switch
                checked={row.is_offer}
                onChange={(on) => onUpdateRow(row.key, on ? { is_offer: true } : { is_offer: false, compare_price: '' })}
              />
              {t('products.variants.onOffer')}
            </label>
          </div>

          {row.is_offer ? (
            <div className="mt-3 w-full max-w-xs">
              <label className="mb-1 block text-xs font-medium text-slate-600">{t('products.variants.offerPriceField')} *</label>
              <InputNumber
                min={0.01}
                step={0.01}
                className="w-full"
                value={numberOrNull(row.compare_price)}
                onChange={(v) => onUpdateRow(row.key, { compare_price: v != null ? String(v) : '' })}
              />
              <p className="mt-1 text-[11px] text-slate-500">{t('products.variants.offerPriceHint')}</p>
            </div>
          ) : null}

          <div className="mt-3 border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="block text-xs font-medium text-slate-600">{t('products.variants.optionsTitle')}</span>
              <Button
                type="button"
                variant="ghost"
                className="!px-2 !py-1 !text-xs"
                onClick={() => onUpdateRow(row.key, { customAttributes: [...(row.customAttributes || []), emptyCustomAttribute()] })}
              >
                {t('products.variants.addOption')}
              </Button>
            </div>
            {Array.isArray(row.customAttributes) && row.customAttributes.length > 0 ? (
              <div className="mt-2 space-y-2">
                {row.customAttributes.map((attr) => {
                  const resolved = resolveCustomAttributeKey(attr.name)
                  const invalid = String(attr.name ?? '').trim() !== '' && !resolved
                  const duplicate =
                    resolved !== '' && row.customAttributes.filter((a) => resolveCustomAttributeKey(a.name) === resolved).length > 1
                  return (
                    <div key={attr.key} className="flex flex-wrap items-start gap-2">
                      <div className="min-w-[120px] flex-1 basis-[120px]">
                        <AutoComplete
                          className="w-full"
                          options={presetOptions}
                          filterOption={(input, option) =>
                            String(option?.label ?? '').toLowerCase().includes(input.toLowerCase()) ||
                            String(option?.value ?? '').toLowerCase().includes(input.toLowerCase())
                          }
                          placeholder={t('products.variants.optionNamePh')}
                          status={invalid || duplicate ? 'error' : undefined}
                          value={attr.name}
                          onChange={(v) => updateAttribute(row, attr.key, { name: v ?? '' })}
                          onBlur={onOptionsTouched}
                        />
                        {invalid ? (
                          <p className="mt-0.5 text-[11px] text-rose-600">{t('products.variants.optionInvalidKey')}</p>
                        ) : duplicate ? (
                          <p className="mt-0.5 text-[11px] text-rose-600">{t('products.variants.optionDuplicateKey')}</p>
                        ) : null}
                      </div>
                      <div className="min-w-[120px] flex-1 basis-[120px]">
                        <input
                          type="text"
                          placeholder={t('products.variants.optionValuePh')}
                          className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm"
                          value={attr.value}
                          onChange={(e) => updateAttribute(row, attr.key, { value: e.target.value })}
                          onBlur={onOptionsTouched}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        className="!px-2 !py-1 !text-xs !text-rose-600 hover:!bg-rose-50"
                        onClick={() =>
                          onUpdateRow(row.key, { customAttributes: row.customAttributes.filter((a) => a.key !== attr.key) })
                        }
                      >
                        {t('products.variants.removeOption')}
                      </Button>
                    </div>
                  )
                })}
              </div>
            ) : null}
          </div>

          <VariantRowImagesField
            rowKey={row.key}
            productId={productId}
            existingImages={row.existingImages ?? []}
            imageFiles={row.imageFiles ?? []}
            removingImageId={removingImageId}
            onRemoveExisting={(image) => onRemoveExistingImage(row, image)}
            onAddFiles={(list) => {
              const files = Array.from(list || []).filter((f) => f.type.startsWith('image/'))
              if (files.length) onUpdateRow(row.key, { imageFiles: [...(row.imageFiles || []), ...files] })
            }}
            onRemoveNewFile={(index) => {
              const next = [...(row.imageFiles || [])]
              next.splice(index, 1)
              onUpdateRow(row.key, { imageFiles: next })
            }}
          />
        </div>
      ))}
    </div>
  )
}
