// Shared create/edit product fields aligned with ProductCreateSchema / ProductUpdateSchema, in numbered
// sections (owner, 2026-12-14): 1 basics · 2 category · 3 price and offer · 4 pictures and video ·
// 5 variants. From 1280px, 1–3 sit beside 4 and a live preview of the product card; the variants take
// the full width below; the buttons stay in view at the bottom. Fields and payload are unchanged.
import { useTranslation } from 'react-i18next'
import { Select, Spin, Switch } from 'antd'
import { DeleteOutlined, PlayCircleOutlined, UploadOutlined } from '@ant-design/icons'
import { Input } from '../../components/ui/Input'
import { RichTextEditor } from '../../components/ui/RichTextEditor.jsx'
import { ProductImagesField } from '../../components/products/ProductImagesField.jsx'
import { MAX_PRODUCT_CATEGORIES, extraCategoryOptions } from '../../utils/productCategoryIds.js'
import {
  PRODUCT_FORM_SECTIONS,
  categoryPath,
  discountPercent,
  offerPriceProblem,
  productFieldId,
} from './productFormSections.js'
import { ProductFormIndex, ProductFormSection, ProductPreviewCard, ProductSaveBar } from './ProductFormParts.jsx'

/** Clothing + common numeric sizes (shoes). */
export const PRODUCT_SIZE_OPTIONS = [
  { label: 'XS', value: 'XS' },
  { label: 'S', value: 'S' },
  { label: 'M', value: 'M' },
  { label: 'L', value: 'L' },
  { label: 'XL', value: 'XL' },
  { label: 'XXL', value: 'XXL' },
  { label: '3XL', value: '3XL' },
  ...['36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46'].map((n) => ({
    label: n,
    value: n,
  })),
]

/**
 * @typedef {Object} ProductEditorFormValues
 * @property {string} storeId
 * @property {string} name
 * @property {string} [categoryId]
 * @property {string} category
 * @property {string} [subCategoryId]
 * @property {string} subCategory
 * @property {string[]} [extraCategoryIds] — categories besides the primary pair above
 * @property {string[]} sizes — the product's size option values (kept in step by the variants builder)
 * @property {string[]} colors — the product's color option values (kept in step by the variants builder)
 * @property {string} description
 * @property {string} price
 * @property {boolean} isOffer
 * @property {string} newPrice
 * @property {boolean} isActive
 * @property {boolean | null} [feeExempt] — null: not the viewer's to see, the switch is hidden
 * @property {File[]} [imageFiles]
 * @property {File | null} [videoFile]
 */

function RequiredMark() {
  const { t } = useTranslation('pages')
  return (
    <span className="ms-0.5 text-rose-500" aria-hidden title={t('products.form.required')}>
      *
    </span>
  )
}

/**
 * @param {{
 *   stores: unknown[]
 *   storesLoading: boolean
 *   storeSelectLocked?: boolean
 *   storeLockedHint?: string — why the store is locked; default: it cannot change while editing
 *   form: ProductEditorFormValues
 *   setForm: (updater: (prev: object) => object) => void
 *   onUserEdit?: () => void — called on every change the user makes (unsaved-changes guard)
 *   errors?: Record<string, string> — required fields still empty (i18n keys), shown under them
 *   statuses: Record<string, import('./productFormSections.js').SectionStatus>
 *   indexHeading?: import('react').ReactNode
 *   categories?: { id: string, name: string, isActive?: boolean, scope?: string }[]
 *   subcategories?: { id: string, name: string, categoryId?: string, isActive?: boolean }[]
 *   categoriesLoading?: boolean
 *   categoriesError?: string | null
 *   categoriesNeedStore?: boolean — no store picked yet, so the category pickers wait for it
 *     (they only list the store's section)
 *   children: React.ReactNode — the buttons, shown in the floating save bar
 *   existingImages?: { id?: number | string; storagePath?: string; url?: string; isFeatured?: boolean }[]
 *   productId?: string | number
 *   onRemoveExistingImage?: (imageId: string | number) => void | Promise<void>
 *   onRemoveAllExistingImages?: () => void | Promise<void>
 *   removingImageIds?: (string | number)[]
 *   removeAllBusy?: boolean
 *   onSetFeaturedImage?: (imageId: string | number) => void | Promise<void>
 *   settingFeaturedId?: string | number | null
 *   variantsSlot?: import('react').ReactNode
 *   variantsAnchorRef?: import('react').RefObject<HTMLElement | null>
 *   variantPricingManaged?: boolean
 *   onPriceChange?: (value: string) => void
 *   feeExemptReason?: 'product' | 'category' | 'store' | null — as saved, to explain an exemption
 *     that does not come from this switch
 *   videoUploading?: boolean
 *   descriptionResetKey?: string | number
 * }} props
 */
export function ProductEditorForm({
  stores,
  storesLoading,
  storeSelectLocked = false,
  storeLockedHint,
  form,
  setForm,
  onUserEdit,
  errors = {},
  statuses,
  indexHeading,
  categories = [],
  subcategories = [],
  categoriesLoading = false,
  categoriesError = null,
  categoriesNeedStore = false,
  children,
  existingImages,
  productId,
  onRemoveExistingImage,
  onRemoveAllExistingImages,
  removingImageIds,
  removeAllBusy,
  onSetFeaturedImage,
  settingFeaturedId,
  variantsSlot,
  variantsAnchorRef,
  variantPricingManaged = false,
  onPriceChange,
  feeExemptReason = null,
  videoUploading = false,
  descriptionResetKey,
}) {
  const { t } = useTranslation('pages')

  /** A change the user made: applied, and reported to the unsaved-changes guard. */
  function edit(updater) {
    setForm(updater)
    onUserEdit?.()
  }

  function handleChange(event) {
    const { name, value } = event.target
    edit((prev) => ({ ...prev, [name]: value }))
  }

  function handlePriceChange(event) {
    const value = event.target.value
    edit((prev) => ({ ...prev, price: value }))
    onPriceChange?.(value)
  }

  const storeList = Array.isArray(stores) ? stores : []
  const storeOptions = storeList.map((s) => ({
    value: String(s.id),
    label:
      s.name != null && String(s.name).trim()
        ? t('shared.storeNamed', { name: s.name, id: s.id })
        : t('shared.storeNumber', { id: s.id }),
  }))
  const selectedStore = storeList.find((s) => String(s?.id) === String(form.storeId))
  const categoryList = Array.isArray(categories) ? categories : []
  // The same name can exist in two sections ("أجهزة كهربائية" for stores and
  // for malls). Only those get their section appended, so the picker can tell
  // them apart while every other name stays as it was.
  const nameCounts = categoryList.reduce((counts, c) => {
    const key = String(c.name ?? '').trim()
    counts.set(key, (counts.get(key) ?? 0) + 1)
    return counts
  }, new Map())
  const categoryOptions = categoryList.map((c) => {
    const name =
      c.scope && nameCounts.get(String(c.name ?? '').trim()) > 1
        ? `${c.name} ${t(`categories.scopes.${c.scope}`)}`
        : c.name
    return {
      value: String(c.id),
      label: c.isActive === false ? `${name} (${t('shared.inactive')})` : name,
    }
  })
  const subcategoryOptions = (Array.isArray(subcategories) ? subcategories : [])
    .filter((sc) => !form.categoryId || String(sc.categoryId) === String(form.categoryId))
    .map((sc) => ({
      value: String(sc.id),
      label:
        sc.isActive === false
          ? `${sc.name} (${t('shared.inactive')})`
          : sc.name,
    }))

  const selectedExtraIds = Array.isArray(form.extraCategoryIds) ? form.extraCategoryIds : []
  const extraOptions = extraCategoryOptions({
    categories: categoryList,
    subcategories: Array.isArray(subcategories) ? subcategories : [],
    primaryId: form.subCategoryId || form.categoryId,
    selectedIds: selectedExtraIds,
    unavailableLabel: (id) => t('products.editor.unavailableCategory', { id }),
  })

  const imageFiles = Array.isArray(form.imageFiles) ? form.imageFiles : []
  const savedCover =
    (existingImages ?? []).find((img) => img.isFeatured && (img.storagePath ?? img.url)) ??
    (existingImages ?? []).find((img) => img.storagePath ?? img.url)
  const path = categoryPath(form)
  const discount = form.isOffer ? discountPercent(form.price, form.newPrice) : null
  const offerProblem = offerPriceProblem(form)
  const errorText = (key) => (errors[key] ? t(errors[key]) : undefined)

  return (
    <div className="space-y-6">
      <ProductFormIndex sections={PRODUCT_FORM_SECTIONS} statuses={statuses} heading={indexHeading} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start">
        <div className="min-w-0 space-y-6">
          <ProductFormSection sectionKey="basic" number={1} status={statuses.basic}>
            <div className="space-y-4">
              <div>
                <label htmlFor={productFieldId('storeId')} className="block text-sm font-medium text-slate-700 mb-1.5">
                  {t('products.editor.store')}
                  {!storeSelectLocked ? <RequiredMark /> : null}
                </label>
                <Select
                  id={productFieldId('storeId')}
                  showSearch
                  optionFilterProp="label"
                  placeholder={
                    storesLoading ? t('products.editor.loadingStores') : t('products.editor.selectStore')
                  }
                  loading={storesLoading}
                  disabled={storesLoading || storeSelectLocked || storeOptions.length === 0}
                  className="w-full"
                  size="large"
                  status={errors.storeId ? 'error' : undefined}
                  value={form.storeId || undefined}
                  onChange={(value) => edit((prev) => ({ ...prev, storeId: value }))}
                  options={storeOptions}
                />
                {errors.storeId ? (
                  <p className="text-xs text-rose-600 mt-1">{errorText('storeId')}</p>
                ) : storeSelectLocked ? (
                  <p className="text-xs text-slate-500 mt-1">{storeLockedHint ?? t('products.editor.storeLocked')}</p>
                ) : !storesLoading && storeOptions.length === 0 ? (
                  <p className="text-xs text-slate-500 mt-1">{t('products.editor.noStores')}</p>
                ) : null}
              </div>
              <Input
                id={productFieldId('name')}
                label={
                  <>
                    {t('products.editor.productName')}
                    <RequiredMark />
                  </>
                }
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder={t('products.editor.productNamePh')}
                required
                error={errorText('name')}
              />
              <RichTextEditor
                label={t('products.editor.description')}
                value={form.description}
                onChange={(html, _delta, source) => {
                  setForm((prev) => ({ ...prev, description: html }))
                  // Loading the saved description is not an edit; typing or pasting is.
                  if (source === 'user') onUserEdit?.()
                }}
                placeholder={t('shared.placeholder')}
                resetKey={descriptionResetKey}
              />
            </div>
          </ProductFormSection>

          <ProductFormSection sectionKey="category" number={2} status={statuses.category}>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  {t('products.editor.category')}
                </label>
                <Select
                  showSearch
                  optionFilterProp="label"
                  className="w-full"
                  size="large"
                  loading={categoriesLoading}
                  disabled={categoriesNeedStore}
                  placeholder={
                    categoriesNeedStore
                      ? t('products.editor.selectStoreFirst')
                      : categoriesLoading
                        ? t('products.editor.loadingCategories')
                        : t('products.editor.selectCategory')
                  }
                  value={form.categoryId || undefined}
                  options={categoryOptions}
                  onChange={(value, option) => {
                    const picked = Array.isArray(option) ? option[0] : option
                    const label = picked?.label ? String(picked.label) : ''
                    edit((prev) => ({
                      ...prev,
                      categoryId: value ? String(value) : '',
                      category: label || '',
                      subCategoryId: '',
                      subCategory: '',
                    }))
                  }}
                />
                {categoriesError ? <p className="text-xs text-amber-600 mt-1">{categoriesError}</p> : null}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  {t('products.editor.subcategory')}
                </label>
                <Select
                  showSearch
                  allowClear
                  optionFilterProp="label"
                  className="w-full"
                  size="large"
                  loading={categoriesLoading}
                  placeholder={
                    !form.categoryId
                      ? t('products.editor.selectCategoryFirst')
                      : t('products.editor.selectSubcategory')
                  }
                  value={form.subCategoryId || undefined}
                  options={subcategoryOptions}
                  disabled={!form.categoryId}
                  onChange={(value, option) => {
                    const picked = Array.isArray(option) ? option[0] : option
                    const label = picked?.label ? String(picked.label) : ''
                    edit((prev) => ({
                      ...prev,
                      subCategoryId: value ? String(value) : '',
                      subCategory: label || '',
                    }))
                  }}
                />
              </div>
              {path.length ? (
                <p className="md:col-span-2 -mt-1 text-sm text-slate-600">
                  <span className="text-slate-400">{t('products.form.categoryPath')}: </span>
                  <span className="font-medium text-slate-800">{path.join(' ‹ ')}</span>
                </p>
              ) : null}
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  {t('products.editor.extraCategories')}
                </label>
                <Select
                  mode="multiple"
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  className="w-full"
                  size="large"
                  loading={categoriesLoading}
                  disabled={categoriesNeedStore}
                  maxCount={MAX_PRODUCT_CATEGORIES - 1}
                  placeholder={
                    categoriesNeedStore
                      ? t('products.editor.selectStoreFirst')
                      : t('products.editor.selectExtraCategories')
                  }
                  value={selectedExtraIds.filter(
                    (id) => String(id) !== String(form.subCategoryId || form.categoryId || ''),
                  )}
                  options={extraOptions}
                  onChange={(values) => edit((prev) => ({ ...prev, extraCategoryIds: values }))}
                />
                <p className="text-xs text-slate-500 mt-1">{t('products.editor.extraCategoriesHint')}</p>
              </div>
            </div>
          </ProductFormSection>

          <ProductFormSection sectionKey="pricing" number={3} status={statuses.pricing}>
            <div className="grid gap-4 md:grid-cols-2">
              <Input
                label={t('products.editor.price')}
                name="price"
                type="number"
                step="0.01"
                min="0"
                value={form.price}
                onChange={handlePriceChange}
                description={
                  variantPricingManaged ? t('products.editor.variantBulkPriceHint') : undefined
                }
              />
              <div className="flex flex-wrap items-center gap-x-8 gap-y-3 md:pt-6">
                <div>
                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                    <span className="text-sm font-medium text-slate-800 whitespace-nowrap">
                      {t('products.editor.onOffer')}
                    </span>
                    <Switch
                      checked={form.isOffer}
                      disabled={variantPricingManaged && !form.isOffer}
                      onChange={(checked) => {
                        // Pricing (and offers) are managed per-variant once the product has
                        // variants, so a new offer can't be started from here — but an
                        // existing offer can always be turned off.
                        if (variantPricingManaged && checked) return
                        edit((prev) => ({ ...prev, isOffer: checked }))
                      }}
                    />
                  </label>
                  {variantPricingManaged ? (
                    <p className="mt-1 text-xs text-slate-500 max-w-xs">
                      {t('products.editor.variantOfferHint')}
                    </p>
                  ) : null}
                </div>
                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                  <span className="text-sm font-medium text-slate-800 whitespace-nowrap">
                    {t('products.editor.active')}
                  </span>
                  <Switch
                    checked={form.isActive}
                    onChange={(checked) => edit((prev) => ({ ...prev, isActive: checked }))}
                  />
                </label>
              </div>

              {form.isOffer ? (
                <div className="md:col-span-2">
                  <div className="flex items-end gap-3">
                    <Input
                      label={t('products.editor.offerPrice')}
                      name="newPrice"
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.newPrice}
                      onChange={handleChange}
                      className="flex-1"
                      disabled={variantPricingManaged}
                    />
                    {discount != null ? (
                      <span
                        className="mb-1.5 rounded-md bg-[#FF7D29]/12 px-2 py-1 text-sm font-semibold text-[#FF7D29]"
                        dir="ltr"
                        title={t('products.form.discountTitle')}
                      >
                        -{discount}%
                      </span>
                    ) : null}
                  </div>
                  {offerProblem ? (
                    <p className="mt-1 text-xs font-medium text-amber-700" role="status">
                      {t('products.form.offerNotLower')}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {form.feeExempt != null ? (
                <div className="md:col-span-2 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3">
                  <label className="flex cursor-pointer select-none items-center justify-between gap-3">
                    <span className="text-sm font-medium text-slate-800">{t('feeExempt.label')}</span>
                    <Switch
                      checked={form.feeExempt}
                      onChange={(checked) => edit((prev) => ({ ...prev, feeExempt: checked }))}
                    />
                  </label>
                  <p className="mt-1 text-xs text-slate-600">{t('feeExempt.productHint')}</p>
                  {!form.feeExempt && (feeExemptReason === 'category' || feeExemptReason === 'store') ? (
                    <p className="mt-1 text-xs font-medium text-emerald-700" role="status">
                      {t(`feeExempt.reason.${feeExemptReason}`)}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </ProductFormSection>
        </div>

        <div className="min-w-0 space-y-6">
          <div className="hidden xl:block">
            <ProductPreviewCard
              name={form.name}
              price={form.price}
              isOffer={form.isOffer}
              newPrice={form.newPrice}
              currency={selectedStore?.currency ?? undefined}
              imageFile={imageFiles[0] ?? null}
              savedImage={
                savedCover && productId != null
                  ? { productId, storagePath: savedCover.storagePath ?? savedCover.url }
                  : null
              }
            />
          </div>

          <ProductFormSection sectionKey="media" number={4} status={statuses.media}>
            <div className="space-y-4">
              <ProductImagesField
                imageFiles={imageFiles}
                onImageFilesChange={(files) => edit((prev) => ({ ...prev, imageFiles: files }))}
                existingImages={existingImages}
                productId={productId}
                onRemoveExistingImage={onRemoveExistingImage}
                onRemoveAllExistingImages={onRemoveAllExistingImages}
                removingImageIds={removingImageIds}
                removeAllBusy={removeAllBusy}
                onSetFeaturedImage={onSetFeaturedImage}
                settingFeaturedId={settingFeaturedId}
              />

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  {t('products.editor.videoFile')}
                </label>
                <div className="relative rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
                  {videoUploading ? (
                    <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg bg-white/75">
                      <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 shadow-sm">
                        <Spin size="small" />
                        <span>{t('products.editor.videoUploading')}</span>
                      </div>
                    </div>
                  ) : null}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-slate-900 text-white">
                        {form.videoFile ? <PlayCircleOutlined /> : <UploadOutlined />}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {form.videoFile
                            ? t('products.editor.selectedVideo', { name: form.videoFile.name })
                            : t('products.editor.videoFileHint')}
                        </p>
                        {form.videoFile ? (
                          <p className="text-xs text-slate-500">
                            {t('products.editor.videoSize', {
                              size: (form.videoFile.size / 1024 / 1024).toFixed(1),
                            })}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 transition-colors hover:border-[#FF7D29] hover:text-[#FF7D29]">
                        <UploadOutlined className="me-2" />
                        {form.videoFile ? t('products.editor.changeVideo') : t('products.editor.chooseVideo')}
                        <input
                          type="file"
                          accept="video/mp4,video/avi,video/mov,video/mkv,video/webm,video/wmv,video/flv,video/m4v"
                          disabled={videoUploading}
                          onChange={(event) => {
                            const file = event.target.files?.[0]
                            edit((prev) => ({
                              ...prev,
                              videoFile: file && /^video\//i.test(file.type) ? file : null,
                            }))
                            event.target.value = ''
                          }}
                          className="hidden"
                        />
                      </label>
                      {form.videoFile ? (
                        <button
                          type="button"
                          disabled={videoUploading}
                          onClick={() => edit((prev) => ({ ...prev, videoFile: null }))}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-red-100 bg-white text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
                          aria-label={t('products.editor.removeVideo')}
                        >
                          <DeleteOutlined />
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </ProductFormSection>
        </div>
      </div>

      {variantsSlot ? (
        <ProductFormSection sectionKey="variants" number={5} status={statuses.variants}>
          <div id="variants" ref={variantsAnchorRef} className="scroll-mt-24">
            {variantsSlot}
          </div>
        </ProductFormSection>
      ) : null}

      <ProductSaveBar>{children}</ProductSaveBar>
    </div>
  )
}
