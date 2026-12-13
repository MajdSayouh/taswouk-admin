// Product options → variants: declare options once (الموديل × اللون …), every combination becomes a
// variant row, then edit them in one compact table with filters and bulk actions. Replaces typing
// one variant card per combination (75 cards for 15 models × 5 colors).
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Switch,
  Table,
  Tag,
  Tooltip,
  message,
} from 'antd'
import {
  CheckOutlined,
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  PictureOutlined,
  PlusOutlined,
} from '@ant-design/icons'
import { Button } from '../ui/Button.jsx'
import { VariantRowImagesField } from './VariantRowImagesField.jsx'
import { variantIdentityKey } from '../../utils/productVariants.js'
import {
  MAX_GENERATED_VARIANTS,
  MAX_OPTION_GROUPS,
  OPTION_NAME_SUGGESTIONS,
  addMissingCombinations,
  addOptionGroup,
  addOptionValues,
  applyBulkChange,
  combinationCount,
  declaredOptionsFromGroups,
  filterRowsByOptions,
  isOfferNotBelowPrice,
  missingCombinations,
  optionGroupsFromRows,
  optionKeyForName,
  removeOptionGroup,
  removeOptionValue,
  renameOptionGroup,
  renameOptionValue,
  rowOptionValue,
  rowsDroppedWithOption,
  rowsWithOptionValue,
  sortRowsByOptions,
  splitOptionValues,
  withRowOptionValue,
} from '../../utils/variantBuilder.js'

const HEX = /^#[0-9a-f]{6}$/i
const SEPARATORS = /[,،;؛\t\r\n]/

function Swatch({ value }) {
  if (!HEX.test(String(value ?? '').trim())) return null
  return (
    <span
      className="inline-block h-3.5 w-3.5 shrink-0 rounded-sm border border-slate-300"
      style={{ backgroundColor: value }}
      aria-hidden
    />
  )
}

function numberOrNull(value) {
  if (value === '' || value == null) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/**
 * @param {{
 *   variantRows: any[]
 *   setVariantRows: (updater: any) => void
 *   basePrice?: string — the product's price field: what new variants get
 *   declaredColors?: string[]
 *   declaredSizes?: string[]
 *   onDeclaredOptionsChange?: (declared: { colors: string[], sizes: string[] }) => void
 *   productId?: string | number | null
 *   onRemoveVariantImage?: (row: any, image: { id: string | number, path: string }) => Promise<void>
 * }} props
 */
export function ProductVariantsBuilder({
  variantRows,
  setVariantRows,
  basePrice = '',
  declaredColors = [],
  declaredSizes = [],
  onDeclaredOptionsChange,
  productId = null,
  onRemoveVariantImage,
}) {
  const { t, i18n } = useTranslation('pages')
  const lang = String(i18n.resolvedLanguage || i18n.language || 'ar').startsWith('ar') ? 'ar' : 'en'
  const rows = useMemo(() => (Array.isArray(variantRows) ? variantRows : []), [variantRows])

  // The options are this editor's own state: derived once from the variants (or, with none yet,
  // from the product's declared colors/sizes), then changed only through the actions below.
  const [groups, setGroups] = useState(() =>
    optionGroupsFromRows(rows, { colors: declaredColors, sizes: declaredSizes, lang }),
  )
  const [drafts, setDrafts] = useState(/** @type {Record<string, string>} */ ({}))
  const [colorPick, setColorPick] = useState('#000000')
  const [newOptionName, setNewOptionName] = useState('')
  const [renamingOption, setRenamingOption] = useState(/** @type {{ id: string, text: string } | null} */ (null))
  const [renamingValue, setRenamingValue] = useState(
    /** @type {{ groupId: string, from: string, text: string } | null} */ (null),
  )
  const [defaultStock, setDefaultStock] = useState('')
  const [filters, setFilters] = useState(/** @type {Record<string, string>} */ ({}))
  const [selectedKeys, setSelectedKeys] = useState(/** @type {string[]} */ ([]))
  const [bulkPrice, setBulkPrice] = useState(/** @type {number | null} */ (null))
  const [bulkOffer, setBulkOffer] = useState(/** @type {number | null} */ (null))
  const [bulkStock, setBulkStock] = useState(/** @type {number | null} */ (null))
  const [removingImageId, setRemovingImageId] = useState(/** @type {string | number | null} */ (null))
  const [focusGroupId, setFocusGroupId] = useState(/** @type {string | null} */ (null))
  const bulkImageInput = useRef(/** @type {HTMLInputElement | null} */ (null))

  const defaults = { price: basePrice, stock: defaultStock }

  function errorText(code) {
    if (code === 'tooManyVariants') return t('products.builder.errors.tooManyVariants', { max: MAX_GENERATED_VARIANTS })
    if (code === 'tooMany') return t('products.builder.errors.tooMany', { max: MAX_OPTION_GROUPS })
    return t(`products.builder.errors.${code}`)
  }

  /** Apply a builder result: rows to the page, options here, declared colors/sizes to the form. */
  function commit(next, { announce = false } = {}) {
    if (next.error) {
      message.error(errorText(next.error))
      return false
    }
    setVariantRows(next.rows)
    setGroups(next.groups)
    onDeclaredOptionsChange?.(declaredOptionsFromGroups(next.groups))
    const keys = new Set(next.rows.map((row) => row.key))
    setSelectedKeys((prev) => prev.filter((key) => keys.has(key)))
    if (announce && next.added > 0) message.success(t('products.builder.added', { count: next.added }))
    return true
  }

  // ── Options ────────────────────────────────────────────────────────────────

  function addOption(name) {
    const next = addOptionGroup({ rows, groups }, name, lang)
    if (commit(next)) {
      setNewOptionName('')
      setFocusGroupId(next.groupId)
    }
  }

  function addValues(groupId, values) {
    if (!values.length) return
    commit(addOptionValues({ rows, groups }, groupId, values, defaults), { announce: true })
  }

  function handleDraftChange(groupId, text) {
    // Typing a comma (or pasting a list) turns every finished part into a value at once.
    if (SEPARATORS.test(text)) {
      const parts = text.split(SEPARATORS)
      const rest = parts.pop() ?? ''
      addValues(groupId, splitOptionValues(parts.join('\n')))
      setDrafts((prev) => ({ ...prev, [groupId]: rest.trimStart() }))
      return
    }
    setDrafts((prev) => ({ ...prev, [groupId]: text }))
  }

  function submitDraft(groupId) {
    const values = splitOptionValues(drafts[groupId])
    if (!values.length) return
    addValues(groupId, values)
    setDrafts((prev) => ({ ...prev, [groupId]: '' }))
  }

  function confirmRemoveValue(group, value) {
    const remaining = group.values.length - 1
    const doomed = remaining > 0 ? rowsWithOptionValue(rows, group, value) : []
    const apply = () => commit(removeOptionValue({ rows, groups }, group.id, value))
    if (doomed.length === 0) {
      apply()
      return
    }
    Modal.confirm({
      title: t('products.builder.confirmRemoveValueTitle', { value }),
      content: t('products.builder.confirmRemoveValueBody', { count: doomed.length }),
      okText: t('products.builder.confirmOk'),
      okButtonProps: { danger: true },
      cancelText: t('products.builder.confirmCancel'),
      onOk: apply,
    })
  }

  function confirmRemoveOption(group) {
    const doomed = rowsDroppedWithOption(rows, group)
    const apply = () => {
      if (commit(removeOptionGroup({ rows, groups }, group.id))) {
        setFilters((prev) => {
          const { [group.id]: _dropped, ...rest } = prev
          return rest
        })
      }
    }
    if (doomed.length === 0) {
      apply()
      return
    }
    Modal.confirm({
      title: t('products.builder.confirmRemoveOptionTitle', { name: group.name }),
      content: t('products.builder.confirmRemoveOptionBody', {
        first: group.values[0],
        count: doomed.length,
      }),
      okText: t('products.builder.confirmOk'),
      okButtonProps: { danger: true },
      cancelText: t('products.builder.confirmCancel'),
      onOk: apply,
    })
  }

  function finishRenameValue() {
    if (!renamingValue) return
    const { groupId, from, text } = renamingValue
    if (commit(renameOptionValue({ rows, groups }, groupId, from, text))) {
      setFilters((prev) => (prev[groupId] === from ? { ...prev, [groupId]: text.trim() } : prev))
      setRenamingValue(null)
    }
  }

  function finishRenameOption() {
    if (!renamingOption) return
    const group = groups.find((g) => g.id === renamingOption.id)
    if (group && group.name.trim() === renamingOption.text.trim()) {
      setRenamingOption(null)
      return
    }
    if (commit(renameOptionGroup({ rows, groups }, renamingOption.id, renamingOption.text, lang))) {
      setRenamingOption(null)
    }
  }

  // ── Rows ───────────────────────────────────────────────────────────────────

  function updateRow(key, patch) {
    setVariantRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  }

  function setRowOption(key, group, value) {
    setVariantRows((prev) =>
      prev.map((row) => (row.key === key ? withRowOptionValue(row, group, value) : row)),
    )
  }

  function removeRows(keys) {
    const doomed = new Set(keys)
    setVariantRows((prev) => prev.filter((row) => !doomed.has(row.key)))
    setSelectedKeys((prev) => prev.filter((key) => !doomed.has(key)))
  }

  function bulk(change) {
    const keys = new Set(selectedKeys)
    setVariantRows((prev) => applyBulkChange(prev, keys, change))
    message.success(t('products.builder.bulkApplied', { count: keys.size }))
  }

  function applyBulkOffer() {
    if (bulkOffer == null) return
    const keys = new Set(selectedKeys)
    const tooHigh = rows.some(
      (row) => keys.has(row.key) && Number(row.price) > 0 && bulkOffer >= Number(row.price),
    )
    if (tooHigh) {
      message.error(t('products.builder.bulkOfferInvalid'))
      return
    }
    bulk({ offerPrice: bulkOffer })
  }

  function addBulkImages(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'))
    if (!files.length) return
    const keys = new Set(selectedKeys)
    setVariantRows((prev) =>
      prev.map((row) =>
        keys.has(row.key) ? { ...row, imageFiles: [...(row.imageFiles || []), ...files] } : row,
      ),
    )
    message.success(t('products.builder.bulkApplied', { count: keys.size }))
  }

  async function removeExistingImage(row, image) {
    if (row.variantId != null && image?.id != null && onRemoveVariantImage) {
      setRemovingImageId(image.id)
      try {
        await onRemoveVariantImage(row, image)
      } catch {
        message.error(t('products.variants.imageRemoveErr'))
        return
      } finally {
        setRemovingImageId(null)
      }
    }
    updateRow(row.key, {
      existingImages: (row.existingImages || []).filter((img) => img.id !== image?.id),
    })
  }

  // ── Derived ────────────────────────────────────────────────────────────────

  const counts = useMemo(() => {
    const out = new Map()
    for (const group of groups) {
      const perValue = new Map()
      for (const row of rows) {
        const value = rowOptionValue(row, group).toLowerCase()
        if (value) perValue.set(value, (perValue.get(value) ?? 0) + 1)
      }
      out.set(group.id, perValue)
    }
    return out
  }, [groups, rows])

  const duplicateKeys = useMemo(() => {
    const seen = new Map()
    for (const row of rows) {
      const identity = variantIdentityKey(row)
      seen.set(identity, [...(seen.get(identity) ?? []), row.key])
    }
    return new Set([...seen.values()].filter((keys) => keys.length > 1).flat())
  }, [rows])

  const shownRows = useMemo(
    () => sortRowsByOptions(filterRowsByOptions(rows, groups, filters), groups),
    [rows, groups, filters],
  )
  const missingCount = useMemo(() => missingCombinations({ rows, groups }).length, [rows, groups])
  const filledGroups = groups.filter((g) => g.values.length > 0)
  const hasFilters = Object.values(filters).some(Boolean)
  const nameSuggestions = OPTION_NAME_SUGGESTIONS.filter(
    (s) => !groups.some((g) => g.key === s.key),
  ).map((s) => (lang === 'ar' ? s.ar : s.en))

  function toggleFilter(groupId, value) {
    setFilters((prev) => ({ ...prev, [groupId]: prev[groupId] === value ? '' : value }))
  }

  // ── Table ──────────────────────────────────────────────────────────────────

  const columns = [
    ...groups.map((group) => ({
      title: group.name,
      key: `opt-${group.id}`,
      render: (_, row) => {
        const value = rowOptionValue(row, group)
        return value ? (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            {group.key === 'color' ? <Swatch value={value} /> : null}
            {value}
          </span>
        ) : (
          <span className="text-amber-600">{t('products.builder.noValue')}</span>
        )
      },
    })),
    {
      title: t('products.builder.col.price'),
      key: 'price',
      width: 130,
      render: (_, row) => (
        <InputNumber
          size="small"
          min={0}
          step={0.01}
          className="!w-full"
          status={numberOrNull(row.price) > 0 ? undefined : 'error'}
          placeholder={basePrice || undefined}
          value={numberOrNull(row.price)}
          onChange={(v) => updateRow(row.key, { price: v != null ? String(v) : '' })}
        />
      ),
    },
    {
      title: t('products.builder.col.offer'),
      key: 'offer',
      width: 130,
      render: (_, row) => {
        const invalid = isOfferNotBelowPrice(row)
        return (
          <Tooltip title={invalid ? t('products.builder.offerNotBelow') : null}>
            <InputNumber
              size="small"
              min={0}
              step={0.01}
              className="!w-full"
              status={invalid ? 'error' : undefined}
              placeholder={t('products.builder.offerPh')}
              value={row.is_offer ? numberOrNull(row.compare_price) : null}
              onChange={(v) =>
                updateRow(
                  row.key,
                  v != null && v > 0
                    ? { is_offer: true, compare_price: String(v) }
                    : { is_offer: false, compare_price: '' },
                )
              }
            />
          </Tooltip>
        )
      },
    },
    {
      title: t('products.builder.col.stock'),
      key: 'stock',
      width: 100,
      render: (_, row) => (
        <InputNumber
          size="small"
          min={0}
          step={1}
          precision={0}
          className="!w-full"
          placeholder="1"
          value={numberOrNull(row.stock_quantity)}
          onChange={(v) => updateRow(row.key, { stock_quantity: v != null ? String(v) : '' })}
        />
      ),
    },
    {
      title: t('products.builder.col.active'),
      key: 'active',
      width: 110,
      render: (_, row) => (
        <span className="inline-flex items-center gap-1.5">
          <Switch
            size="small"
            checked={row.status !== 'inactive'}
            onChange={(on) => updateRow(row.key, { status: on ? 'active' : 'inactive' })}
          />
          {row.status === 'out_of_stock' && !(Number(row.stock_quantity) > 0) ? (
            <Tag color="orange" className="!m-0 !text-[11px]">
              {t('products.builder.soldOut')}
            </Tag>
          ) : null}
        </span>
      ),
    },
    {
      title: '',
      key: 'tags',
      width: 120,
      render: (_, row) => {
        const imageCount = (row.existingImages?.length ?? 0) + (row.imageFiles?.length ?? 0)
        return (
          <span className="inline-flex flex-wrap items-center gap-1">
            {row.variantId == null ? (
              <Tag color="green" className="!m-0 !text-[11px]">
                {t('products.builder.newTag')}
              </Tag>
            ) : null}
            {duplicateKeys.has(row.key) ? (
              <Tag color="red" className="!m-0 !text-[11px]">
                {t('products.builder.duplicateTag')}
              </Tag>
            ) : null}
            {imageCount > 0 ? (
              <Tooltip title={t('products.builder.imagesCount', { count: imageCount })}>
                <span className="inline-flex items-center gap-0.5 text-xs text-slate-500">
                  <PictureOutlined /> {imageCount}
                </span>
              </Tooltip>
            ) : null}
          </span>
        )
      },
    },
    {
      title: '',
      key: 'remove',
      width: 44,
      render: (_, row) => (
        <Tooltip title={t('products.builder.removeRow')}>
          <button
            type="button"
            onClick={() => removeRows([row.key])}
            className="inline-flex h-7 w-7 items-center justify-center rounded text-rose-600 hover:bg-rose-50"
            aria-label={t('products.builder.removeRow')}
          >
            <DeleteOutlined />
          </button>
        </Tooltip>
      ),
    },
  ]

  function renderExpanded(row) {
    return (
      <div className="space-y-3 py-1">
        <div className="flex flex-wrap items-end gap-3">
          {groups.map((group) => (
            <div key={group.id} className="min-w-[150px]">
              <label className="mb-1 block text-xs font-medium text-slate-600">{group.name}</label>
              <Select
                size="small"
                className="w-full"
                value={rowOptionValue(row, group) || undefined}
                placeholder={t('products.builder.noValue')}
                options={group.values.map((v) => ({ value: v, label: v }))}
                onChange={(v) => setRowOption(row.key, group, v)}
              />
            </div>
          ))}
          <div className="w-[180px]">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              {t('products.builder.sku')}
            </label>
            <Input
              size="small"
              value={row.sku}
              onChange={(e) => updateRow(row.key, { sku: e.target.value })}
            />
          </div>
        </div>
        <VariantRowImagesField
          rowKey={row.key}
          productId={productId}
          existingImages={row.existingImages ?? []}
          imageFiles={row.imageFiles ?? []}
          removingImageId={removingImageId}
          onRemoveExisting={(image) => removeExistingImage(row, image)}
          onAddFiles={(list) => {
            const files = Array.from(list || []).filter((f) => f.type.startsWith('image/'))
            if (files.length) updateRow(row.key, { imageFiles: [...(row.imageFiles || []), ...files] })
          }}
          onRemoveNewFile={(index) => {
            const next = [...(row.imageFiles || [])]
            next.splice(index, 1)
            updateRow(row.key, { imageFiles: next })
          }}
        />
      </div>
    )
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">
          {t('products.builder.title')}
          {rows.length > 0 ? (
            <span className="ms-2 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">
              {t('products.builder.countTitle', { count: rows.length })}
            </span>
          ) : null}
        </h3>
        <p className="mt-1 text-xs text-slate-500">{t('products.builder.hint')}</p>
      </div>

      {/* Options */}
      <div className="space-y-3">
        {groups.map((group) => {
          const perValue = counts.get(group.id) ?? new Map()
          return (
            <div key={group.id} className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                {renamingOption?.id === group.id ? (
                  <span className="inline-flex items-center gap-1">
                    <Input
                      size="small"
                      autoFocus
                      className="!w-48"
                      value={renamingOption.text}
                      status={optionKeyForName(renamingOption.text) ? undefined : 'error'}
                      onChange={(e) => setRenamingOption({ id: group.id, text: e.target.value })}
                      onPressEnter={(e) => {
                        e.preventDefault()
                        finishRenameOption()
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setRenamingOption(null)
                      }}
                    />
                    <button type="button" className="text-emerald-600 px-1" onClick={finishRenameOption} aria-label={t('products.builder.renameOption')}>
                      <CheckOutlined />
                    </button>
                    <button type="button" className="text-slate-500 px-1" onClick={() => setRenamingOption(null)} aria-label={t('products.builder.confirmCancel')}>
                      <CloseOutlined />
                    </button>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-800">{group.name}</span>
                    <span className="text-xs text-slate-400">({group.values.length})</span>
                    <Tooltip title={t('products.builder.renameOption')}>
                      <button
                        type="button"
                        className="text-slate-400 hover:text-[#FF7D29]"
                        onClick={() => setRenamingOption({ id: group.id, text: group.name })}
                        aria-label={t('products.builder.renameOption')}
                      >
                        <EditOutlined />
                      </button>
                    </Tooltip>
                  </span>
                )}
                <Tooltip title={t('products.builder.removeOption')}>
                  <button
                    type="button"
                    className="inline-flex h-7 w-7 items-center justify-center rounded text-rose-600 hover:bg-rose-50"
                    onClick={() => confirmRemoveOption(group)}
                    aria-label={t('products.builder.removeOption')}
                  >
                    <DeleteOutlined />
                  </button>
                </Tooltip>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {group.values.map((value) => {
                  const count = perValue.get(value.toLowerCase()) ?? 0
                  const active = filters[group.id] === value
                  if (renamingValue?.groupId === group.id && renamingValue.from === value) {
                    return (
                      <span key={value} className="inline-flex items-center gap-1">
                        <Input
                          size="small"
                          autoFocus
                          className="!w-40"
                          value={renamingValue.text}
                          onChange={(e) => setRenamingValue({ ...renamingValue, text: e.target.value })}
                          onPressEnter={(e) => {
                            e.preventDefault()
                            finishRenameValue()
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') setRenamingValue(null)
                          }}
                        />
                        <button type="button" className="text-emerald-600 px-1" onClick={finishRenameValue} aria-label={t('products.builder.renameValue')}>
                          <CheckOutlined />
                        </button>
                        <button type="button" className="text-slate-500 px-1" onClick={() => setRenamingValue(null)} aria-label={t('products.builder.confirmCancel')}>
                          <CloseOutlined />
                        </button>
                      </span>
                    )
                  }
                  return (
                    <span
                      key={value}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors ${
                        active
                          ? 'border-[#FF7D29] bg-orange-50 text-[#c2541a]'
                          : count === 0
                            ? 'border-dashed border-slate-300 bg-slate-50 text-slate-400'
                            : 'border-slate-200 bg-slate-50 text-slate-800'
                      }`}
                    >
                      <button
                        type="button"
                        className="inline-flex items-center gap-1"
                        title={t('products.builder.valueCountTitle', { count })}
                        aria-pressed={active}
                        onClick={() => toggleFilter(group.id, value)}
                      >
                        {group.key === 'color' ? <Swatch value={value} /> : null}
                        <span>{value}</span>
                        <span className="text-[10px] text-slate-400">{count}</span>
                      </button>
                      <button
                        type="button"
                        className="text-slate-400 hover:text-[#FF7D29]"
                        onClick={() => setRenamingValue({ groupId: group.id, from: value, text: value })}
                        aria-label={t('products.builder.renameValue')}
                        title={t('products.builder.renameValue')}
                      >
                        <EditOutlined className="text-[10px]" />
                      </button>
                      <button
                        type="button"
                        className="text-slate-400 hover:text-rose-600"
                        onClick={() => confirmRemoveValue(group, value)}
                        aria-label={t('products.builder.removeValue')}
                        title={t('products.builder.removeValue')}
                      >
                        <CloseOutlined className="text-[10px]" />
                      </button>
                    </span>
                  )
                })}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                {group.key === 'color' ? (
                  <input
                    type="color"
                    value={colorPick}
                    onChange={(e) => {
                      setColorPick(e.target.value)
                      setDrafts((prev) => ({ ...prev, [group.id]: e.target.value.toUpperCase() }))
                    }}
                    className="h-8 w-10 shrink-0 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
                    title={t('products.builder.pickColor')}
                    aria-label={t('products.builder.pickColor')}
                  />
                ) : null}
                <Input
                  autoFocus={focusGroupId === group.id}
                  className="!min-w-[220px] !flex-1"
                  placeholder={t('products.builder.valuesPh')}
                  value={drafts[group.id] ?? ''}
                  onChange={(e) => handleDraftChange(group.id, e.target.value)}
                  // A text input drops the line breaks of a pasted column, gluing the values into
                  // one: read the clipboard before it does.
                  onPaste={(e) => {
                    const text = e.clipboardData?.getData('text') ?? ''
                    if (!SEPARATORS.test(text)) return
                    e.preventDefault()
                    addValues(group.id, splitOptionValues(`${drafts[group.id] ?? ''}${text}`))
                    setDrafts((prev) => ({ ...prev, [group.id]: '' }))
                  }}
                  onPressEnter={(e) => {
                    e.preventDefault()
                    submitDraft(group.id)
                  }}
                />
                <Button type="button" variant="secondary" onClick={() => submitDraft(group.id)}>
                  <PlusOutlined className="me-1" />
                  {t('products.builder.addValues')}
                </Button>
              </div>
            </div>
          )
        })}

        {groups.length < MAX_OPTION_GROUPS ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white/60 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                className="!w-56"
                value={newOptionName}
                placeholder={t('products.builder.optionNamePh')}
                onChange={(e) => setNewOptionName(e.target.value)}
                onPressEnter={(e) => {
                  e.preventDefault()
                  if (newOptionName.trim()) addOption(newOptionName)
                }}
                status={newOptionName.trim() && !optionKeyForName(newOptionName) ? 'error' : undefined}
              />
              <Button
                type="button"
                variant="secondary"
                disabled={!newOptionName.trim()}
                onClick={() => addOption(newOptionName)}
              >
                <PlusOutlined className="me-1" />
                {t('products.builder.addOption')}
              </Button>
              {nameSuggestions.length > 0 ? (
                <span className="inline-flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                  {t('products.builder.suggestions')}
                  {nameSuggestions.slice(0, 5).map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => addOption(name)}
                      className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-slate-700 hover:border-[#FF7D29] hover:text-[#FF7D29]"
                    >
                      + {name}
                    </button>
                  ))}
                </span>
              ) : null}
            </div>
            {groups.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">{t('products.builder.noOptions')}</p>
            ) : null}
          </div>
        ) : null}

        {filledGroups.length > 0 ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600">
            <span>
              {t('products.builder.comboSummary', {
                formula: filledGroups.map((g) => `${g.values.length} ${g.name}`).join(' × '),
                count: combinationCount(groups),
              })}
            </span>
            <span className="inline-flex flex-wrap items-center gap-2">
              {t('products.builder.defaultsLabel')}
              {Number(basePrice) > 0 ? (
                <span className="font-medium text-slate-800">
                  {t('products.builder.defaultPrice', { price: basePrice })}
                </span>
              ) : (
                <span className="text-amber-700">{t('products.builder.defaultPriceMissing')}</span>
              )}
              <span className="inline-flex items-center gap-1">
                {t('products.builder.defaultStock')}
                <InputNumber
                  size="small"
                  min={0}
                  precision={0}
                  className="!w-20"
                  placeholder="1"
                  value={numberOrNull(defaultStock)}
                  onChange={(v) => setDefaultStock(v != null ? String(v) : '')}
                />
              </span>
            </span>
            {missingCount > 0 ? (
              <button
                type="button"
                className="font-medium text-[#c2541a] underline-offset-2 hover:underline"
                onClick={() => commit(addMissingCombinations({ rows, groups }, defaults), { announce: true })}
              >
                {t('products.builder.addMissing', { count: missingCount })}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Variants table */}
      {rows.length > 0 ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {filledGroups.map((group) => (
              <Select
                key={group.id}
                size="small"
                allowClear
                showSearch
                className="min-w-[150px]"
                placeholder={t('products.builder.filterAll', { name: group.name })}
                value={filters[group.id] || undefined}
                options={group.values.map((v) => ({ value: v, label: `${group.name}: ${v}` }))}
                onChange={(v) => setFilters((prev) => ({ ...prev, [group.id]: v ?? '' }))}
              />
            ))}
            {hasFilters ? (
              <button type="button" className="text-xs text-slate-500 hover:text-slate-800" onClick={() => setFilters({})}>
                {t('products.builder.clearFilters')}
              </button>
            ) : null}
            <span className="ms-auto text-xs text-slate-500">
              {t('products.builder.showing', { shown: shownRows.length, total: rows.length })}
            </span>
            <button
              type="button"
              className="text-xs font-medium text-[#c2541a] hover:underline"
              onClick={() => setSelectedKeys(shownRows.map((row) => row.key))}
            >
              {t('products.builder.selectShown', { count: shownRows.length })}
            </button>
          </div>

          {selectedKeys.length > 0 ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-orange-200 bg-orange-50/70 p-2.5 text-xs">
              <span className="font-semibold text-slate-800">
                {t('products.builder.selected', { count: selectedKeys.length })}
              </span>
              <button type="button" className="text-slate-500 hover:text-slate-800" onClick={() => setSelectedKeys([])}>
                {t('products.builder.clearSelection')}
              </button>
              <span className="h-4 w-px bg-orange-200" aria-hidden />
              <span className="inline-flex items-center gap-1">
                {t('products.builder.bulkPrice')}
                <InputNumber size="small" min={0.01} step={0.01} className="!w-24" value={bulkPrice} onChange={setBulkPrice} />
                <Button type="button" variant="secondary" className="!px-2 !py-1 !text-xs" disabled={!(bulkPrice > 0)} onClick={() => bulk({ price: bulkPrice })}>
                  {t('products.builder.apply')}
                </Button>
              </span>
              <span className="inline-flex items-center gap-1">
                {t('products.builder.bulkOffer')}
                <InputNumber size="small" min={0.01} step={0.01} className="!w-24" value={bulkOffer} onChange={setBulkOffer} />
                <Button type="button" variant="secondary" className="!px-2 !py-1 !text-xs" disabled={!(bulkOffer > 0)} onClick={applyBulkOffer}>
                  {t('products.builder.apply')}
                </Button>
                <Button type="button" variant="ghost" className="!px-2 !py-1 !text-xs" onClick={() => bulk({ clearOffer: true })}>
                  {t('products.builder.endOffer')}
                </Button>
              </span>
              <span className="inline-flex items-center gap-1">
                {t('products.builder.bulkStock')}
                <InputNumber size="small" min={0} precision={0} className="!w-20" value={bulkStock} onChange={setBulkStock} />
                <Button type="button" variant="secondary" className="!px-2 !py-1 !text-xs" disabled={bulkStock == null} onClick={() => bulk({ stock: bulkStock })}>
                  {t('products.builder.apply')}
                </Button>
              </span>
              <span className="inline-flex items-center gap-1">
                <Button type="button" variant="secondary" className="!px-2 !py-1 !text-xs" onClick={() => bulk({ status: 'active' })}>
                  {t('products.builder.activate')}
                </Button>
                <Button type="button" variant="secondary" className="!px-2 !py-1 !text-xs" onClick={() => bulk({ status: 'inactive' })}>
                  {t('products.builder.deactivate')}
                </Button>
              </span>
              <input
                ref={bulkImageInput}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  addBulkImages(e.target.files)
                  e.target.value = ''
                }}
              />
              <Button type="button" variant="secondary" className="!px-2 !py-1 !text-xs" onClick={() => bulkImageInput.current?.click()}>
                <PictureOutlined className="me-1" />
                {t('products.builder.bulkImage')}
              </Button>
              <Popconfirm
                title={t('products.builder.bulkDeleteConfirm', { count: selectedKeys.length })}
                okText={t('products.builder.confirmOk')}
                cancelText={t('products.builder.confirmCancel')}
                okButtonProps={{ danger: true }}
                onConfirm={() => removeRows(selectedKeys)}
              >
                <Button type="button" variant="ghost" className="!px-2 !py-1 !text-xs !text-rose-600 hover:!bg-rose-50">
                  <DeleteOutlined className="me-1" />
                  {t('products.builder.bulkDelete')}
                </Button>
              </Popconfirm>
            </div>
          ) : null}

          <Table
            size="small"
            rowKey="key"
            dataSource={shownRows}
            columns={columns}
            scroll={{ x: 'max-content' }}
            rowSelection={{
              selectedRowKeys: selectedKeys,
              onChange: (keys) => setSelectedKeys(keys.map(String)),
              preserveSelectedRowKeys: true,
            }}
            expandable={{ expandedRowRender: renderExpanded }}
            rowClassName={(row) => (row.variantId == null ? '[&>td]:!bg-emerald-50/50' : '')}
            pagination={{
              defaultPageSize: 50,
              showSizeChanger: true,
              pageSizeOptions: [25, 50, 100, 200],
              hideOnSinglePage: true,
            }}
            locale={{ emptyText: t('products.builder.noMatch') }}
          />
        </div>
      ) : groups.length > 0 ? (
        <p className="text-sm text-slate-500">{t('products.builder.empty')}</p>
      ) : null}
    </div>
  )
}
