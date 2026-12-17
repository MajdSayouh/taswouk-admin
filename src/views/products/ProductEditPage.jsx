// View: edit product — PUT /api/products/{id}.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams, Link, useLocation, useSearchParams } from 'react-router-dom'
import { Alert, Spin, message } from 'antd'
import * as productService from '../../services/productService.js'
import { queryKeys } from '../../query/queryKeys.js'
import { useCategoriesViewModel } from '../../viewmodels/useCategoriesViewModel.js'
import { buildProductUpdatePayload } from '../../utils/productWritePayload.js'
import { extraCategoryIdsFromApi } from '../../utils/productCategoryIds.js'
import { Button } from '../../components/ui/Button'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard.js'
import {
  firstErrorField,
  focusProductField,
  productFormErrors,
  productSectionStatuses,
  scrollToProductSection,
  variantRowsChangedBeyondStatus,
} from './productFormSections.js'
import { ProductEditorForm } from './ProductEditorForm.jsx'
import { ProductVariantsBuilder } from '../../components/products/ProductVariantsBuilder.jsx'
import {
  normalizeVariantList,
  dedupeVariantListById,
  mapApiVariantToRow,
  reconcileVariantColorsWithProductOptions,
  parseVariantIdFromDto,
  getValidVariantRowsForSave,
  getIncompleteVariantRows,
  withDefaultedVariantPrices,
  normalizeVariantRowAttributes,
  findDuplicateVariantCombo,
  buildVariantBatch,
  isEmptyVariantBatch,
  variantUpdateFingerprint,
  isVariantOfferPriceMissing,
  isActiveVariantRow,
  validateCustomAttributes,
  OPTION_ERROR_MESSAGE_KEYS,
} from '../../utils/productVariants.js'
import {
  categoriesForProductPicker,
  categoryScopeForStoreId,
  subcategoriesForProductPicker,
  withSelectedRow,
} from '../../utils/categoryPicker.js'
import { storesListQuery } from '../../query/fetchers/storesList.js'
import { productServiceByKey, storeServiceKey } from '../../constants/services.js'
import { ProductServiceBar } from '../../components/products/ProductServiceBar.jsx'

function commaSplit(s) {
  if (s == null || String(s).trim() === '') return []
  return String(s)
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
}

function normalizeSizesFromApi(raw) {
  if (Array.isArray(raw)) return raw.map((x) => String(x).trim()).filter(Boolean)
  return commaSplit(raw)
}

function normalizeColorsFromApi(raw) {
  if (Array.isArray(raw)) return raw.map((c) => String(c).trim()).filter(Boolean)
  return commaSplit(raw)
}

function findCategoryMatch(categories, value) {
  const normalized = String(value ?? '').trim()
  if (!normalized) return null
  const byId = categories.find((c) => String(c.id ?? '').trim() === normalized)
  if (byId) return { id: String(byId.id), name: String(byId.name ?? '').trim() }
  const target = normalized.toLowerCase()
  const byName = categories.find((c) => String(c.name ?? '').trim().toLowerCase() === target)
  if (byName) return { id: String(byName.id), name: String(byName.name ?? '').trim() }
  return null
}

function findSubcategoryMatch(subcategories, categoryId, value) {
  const normalized = String(value ?? '').trim()
  if (!normalized) return null
  const scoped = subcategories.filter((s) => !categoryId || String(s.categoryId) === String(categoryId))
  const byId = scoped.find((s) => String(s.id ?? '').trim() === normalized)
  if (byId) {
    return {
      id: String(byId.id),
      name: String(byId.name ?? '').trim(),
      categoryId: String(byId.categoryId ?? ''),
    }
  }
  const target = normalized.toLowerCase()
  const byName = scoped.find((s) => String(s.name ?? '').trim().toLowerCase() === target)
  if (byName) {
    return {
      id: String(byName.id),
      name: String(byName.name ?? '').trim(),
      categoryId: String(byName.categoryId ?? ''),
    }
  }
  return null
}

/** A standard variant has no customer-selectable options (including repaired legacy rows). */
function isStandardPriceVariantRow(row) {
  if (row?.hasLegacyStandardAttribute) return true
  if (String(row?.color ?? '').trim() || String(row?.size ?? '').trim()) return false
  return !(Array.isArray(row?.customAttributes) ? row.customAttributes : []).some(
    (attribute) =>
      String(attribute?.name ?? '').trim() || String(attribute?.value ?? '').trim(),
  )
}

/** @param {unknown} images */
function mapExistingImages(images) {
  if (!Array.isArray(images)) return []
  const out = []
  for (let i = 0; i < images.length; i++) {
    const img = images[i]
    if (typeof img === 'object' && img != null && img.image) {
      out.push({
        id: img.id,
        storagePath: img.image,
        isFeatured: Boolean(img.is_featured),
      })
    } else if (typeof img === 'string') {
      out.push({ storagePath: img })
    }
  }
  return out
}

export function ProductEditPage() {
  const { t, i18n } = useTranslation('pages')
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const returnToParam = searchParams.get('return_to')
  const productsReturnTo =
    typeof returnToParam === 'string' &&
    (returnToParam.startsWith('/products') || returnToParam.startsWith('/moderation'))
      ? returnToParam
      : '/products'
  const variantsAnchorRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const queryClient = useQueryClient()
  const [removingImageIds, setRemovingImageIds] = useState(/** @type {(string | number)[]} */ ([]))
  const [removeAllBusy, setRemoveAllBusy] = useState(false)
  const [settingFeaturedId, setSettingFeaturedId] = useState(/** @type {string | number | null} */ (null))
  const [productSaving, setProductSaving] = useState(false)
  const [videoUploading, setVideoUploading] = useState(false)

  const storesQuery = useQuery(storesListQuery())

  const productQuery = useQuery({
    queryKey: queryKeys.products.detail(id),
    queryFn: () => productService.getProductById(id),
    enabled: id != null && id !== '',
  })

  const variantsQuery = useQuery({
    queryKey: queryKeys.products.variants(id),
    queryFn: () => productService.listProductVariants(id),
    enabled: id != null && id !== '',
  })

  const stores = Array.isArray(storesQuery.data) ? storesQuery.data : []
  const storesLoading = storesQuery.isFetching
  const storesError = storesQuery.error?.message ?? null
  // The whole tree: what the product's saved category is resolved against, whichever
  // section it is in.
  const {
    categories,
    subcategories,
    loading: allCategoriesLoading,
    error: allCategoriesError,
  } = useCategoriesViewModel()

  const [variantRows, setVariantRows] = useState([])
  const [variantsUiReady, setVariantsUiReady] = useState(false)
  const serverVariantIdsRef = useRef(/** @type {(string | number)[]} */ ([]))
  const initialVariantFingerprintsRef = useRef(new Map())
  const submitInFlightRef = useRef(false)
  const standardVariantPriceRef = useRef(/** @type {string | null} */ (null))
  const priceEditedRef = useRef(false)

  const [form, setForm] = useState({
    storeId: '',
    name: '',
    categoryId: '',
    category: '',
    subCategoryId: '',
    subCategory: '',
    extraCategoryIds: [],
    sizes: [],
    colors: [],
    imageFiles: [],
    description: '',
    price: '',
    isOffer: false,
    newPrice: '',
    isActive: true,
    videoFile: null,
  })

  // Only the store's section is offered, whether or not the backend enforces sections yet
  // (see ProductCreatePage). Without a scope (no store, or a store with no type) this is
  // the same query as the whole tree above, so nothing extra is fetched.
  const categoryScope = categoryScopeForStoreId(stores, form.storeId)
  const {
    categories: scopedCategories,
    subcategories: scopedSubcategories,
    loading: scopedCategoriesLoading,
    error: scopedCategoriesError,
  } = useCategoriesViewModel({ scope: categoryScope })
  const categoriesLoading = allCategoriesLoading || scopedCategoriesLoading
  const categoriesError = scopedCategoriesError ?? allCategoriesError

  // A product saved before enforcement can sit in another section; its current category
  // is still listed so the form shows it rather than a bare id.
  const offeredCategories = useMemo(
    () =>
      categoryScope ? withSelectedRow(scopedCategories, categories, form.categoryId) : categories,
    [categoryScope, scopedCategories, categories, form.categoryId],
  )
  const offeredSubcategories = useMemo(
    () =>
      categoryScope
        ? withSelectedRow(scopedSubcategories, subcategories, form.subCategoryId)
        : subcategories,
    [categoryScope, scopedSubcategories, subcategories, form.subCategoryId],
  )

  const pickerCategories = useMemo(
    () => categoriesForProductPicker(offeredCategories, { selectedCategoryId: form.categoryId }),
    [offeredCategories, form.categoryId],
  )
  const pickerSubcategories = useMemo(
    () =>
      subcategoriesForProductPicker(offeredSubcategories, offeredCategories, {
        selectedSubcategoryId: form.subCategoryId,
      }),
    [offeredSubcategories, offeredCategories, form.subCategoryId],
  )
  const validVariantRows = getValidVariantRowsForSave(variantRows)
  const variantPricingManaged =
    validVariantRows.length > 0 || variantRows.some((row) => row.variantId != null)

  const pendingChanges = productQuery.data?.pending_changes ?? null
  // A merchant's pending edit is what is being reviewed, so the form opens on it rather than on
  // the published copy. Saving then corrects that edit (see `editPending` below).
  const raw = useMemo(() => {
    const product = productQuery.data
    if (!product || !pendingChanges) return product
    const { category_id: pendingCategoryId, category_ids: pendingCategoryIds, ...content } = pendingChanges
    // A full list carries the primary first, and may empty it.
    const categoryId = pendingCategoryIds ? (pendingCategoryIds[0] ?? null) : pendingCategoryId
    return {
      ...product,
      ...content,
      ...(pendingCategoryIds ? { category_ids: pendingCategoryIds } : null),
      ...(categoryId != null || pendingCategoryIds
        ? {
            category_id: categoryId,
            category: undefined,
            sub_category: undefined,
            category_details: undefined,
          }
        : null),
    }
  }, [productQuery.data, pendingChanges])

  useEffect(() => {
    setVariantsUiReady(false)
    setVariantRows([])
    serverVariantIdsRef.current = []
    initialVariantFingerprintsRef.current = new Map()
    standardVariantPriceRef.current = null
    priceEditedRef.current = false
  }, [id])

  useEffect(() => {
    if (variantsUiReady) return
    if (!raw) return
    if (variantsQuery.isPending) return
    // Do NOT fall back to an empty list on a failed variants fetch — that previously let the
    // save flow believe the product had zero existing variants, silently RE-CREATING every
    // color/size combo (with default price/stock and no images) alongside the real ones still
    // sitting on the server. Leave `variantsUiReady` false instead; the section below renders a
    // retry prompt and `handleSubmit` refuses to save until this succeeds.
    if (variantsQuery.isError) return
    const list = dedupeVariantListById(normalizeVariantList(variantsQuery.data ?? []))
    const lang = String(i18n.resolvedLanguage || i18n.language || 'ar').split('-')[0]
    const apiRows = list.map((v) => mapApiVariantToRow(v, lang))
    const rows = reconcileVariantColorsWithProductOptions(
      apiRows,
      normalizeColorsFromApi(raw?.colors),
    )
    setVariantRows(rows)
    const standardPriceRow = rows.find(isStandardPriceVariantRow)
    if (standardPriceRow?.price != null && String(standardPriceRow.price).trim() !== '') {
      standardVariantPriceRef.current = String(standardPriceRow.price)
      if (!priceEditedRef.current) {
        setForm((current) => ({ ...current, price: standardVariantPriceRef.current }))
      }
    }
    serverVariantIdsRef.current = list.map((v) => parseVariantIdFromDto(v)).filter((vid) => vid != null)
    initialVariantFingerprintsRef.current = new Map(
      rows
        .filter((row) => row.variantId != null)
        .map((row) => [Number(row.variantId), variantUpdateFingerprint(row)]),
    )
    setVariantsUiReady(true)
  }, [raw, variantsQuery.isPending, variantsQuery.isError, variantsQuery.data, variantsUiReady, i18n])

  useLayoutEffect(() => {
    if (location.hash !== '#variants') return
    if (!raw) return
    const el = variantsAnchorRef.current
    if (!el) return
    const raf = requestAnimationFrame(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    return () => cancelAnimationFrame(raf)
  }, [location.hash, raw])

  // Switching a saved variant on/off is saved at once (one batch request, status only), as the
  // editor always did; everything else still waits for «حفظ».
  const handleCommitVariantStatus = useCallback(
    async (rows, status) => {
      await productService.saveProductVariantsBatch(id, {
        create: [],
        update: rows.map((row) => ({ id: Number(row.variantId), status })),
        delete: [],
      })
      await queryClient.invalidateQueries({ queryKey: queryKeys.products.root, refetchType: 'none' })
    },
    [id, queryClient],
  )

  const handleRemoveVariantImage = useCallback(
    async (row, image) => {
      if (row.variantId == null || image?.id == null) return
      await productService.deleteProductVariantImage(id, row.variantId, image.id)
    },
    [id],
  )

  const existingImages = useMemo(() => mapExistingImages(raw?.images), [raw?.images])

  // Unsaved changes: only what the user does counts (onUserEdit, the builder's rows), never loading
  // the product, resolving its category or a background refetch — see the hydration effects below.
  const { markDirty, markClean } = useUnsavedChangesGuard()
  const setVariantRowsByUser = useCallback(
    (update) =>
      setVariantRows((prev) => {
        const next = typeof update === 'function' ? update(prev) : update
        // Switching a saved variant on/off is saved at once (handleCommitVariantStatus).
        if (variantRowsChangedBeyondStatus(prev, next)) markDirty()
        return next
      }),
    [markDirty],
  )
  const [showErrors, setShowErrors] = useState(false)

  async function handleRemoveExistingImage(imageId) {
    setRemovingImageIds((prev) => [...prev, imageId])
    try {
      await productService.deleteProductImage(id, imageId)
      await queryClient.invalidateQueries({ queryKey: queryKeys.products.detail(id) })
      message.success(t('products.edit.imageRemoved'))
    } catch (err) {
      message.error(err?.message ?? t('products.edit.imageRemoveErr'))
    } finally {
      setRemovingImageIds((prev) => prev.filter((x) => x !== imageId))
    }
  }

  async function handleSetFeaturedImage(imageId) {
    setSettingFeaturedId(imageId)
    try {
      await productService.setFeaturedProductImage(id, imageId)
      await queryClient.invalidateQueries({ queryKey: queryKeys.products.detail(id) })
      await queryClient.invalidateQueries({ queryKey: queryKeys.products.root })
      message.success(t('products.edit.coverUpdated'))
    } catch (err) {
      message.error(err?.message ?? t('products.edit.coverErr'))
    } finally {
      setSettingFeaturedId(null)
    }
  }

  async function handleRemoveAllExistingImages() {
    const imgs = existingImages.filter((img) => img.id != null)
    if (!imgs.length) return
    setRemoveAllBusy(true)
    setRemovingImageIds(imgs.map((i) => i.id))
    try {
      await Promise.all(imgs.map((img) => productService.deleteProductImage(id, img.id)))
      await queryClient.invalidateQueries({ queryKey: queryKeys.products.detail(id) })
      message.success(t('products.edit.allRemoved'))
    } catch (err) {
      message.error(err?.message ?? t('products.edit.allRemoveErr'))
    } finally {
      setRemoveAllBusy(false)
      setRemovingImageIds([])
    }
  }

  const hydratedProductIdRef = useRef(/** @type {string | null} */ (null))
  const hydratedCategoryProductIdRef = useRef(/** @type {string | null} */ (null))
  const [descriptionResetTick, setDescriptionResetTick] = useState(0)

  useEffect(() => {
    if (!raw) return
    // Only hydrate the form from the server once per product. Background refetches
    // (window-focus refetch, cache invalidation from image/variant actions) update `raw`
    // without the user's consent to discard in-progress edits — a full setForm here would
    // silently wipe unsaved changes (e.g. text just pasted into the description editor).
    if (hydratedProductIdRef.current === id) return
    hydratedProductIdRef.current = id
    setDescriptionResetTick((t) => t + 1)
    setForm({
      storeId: raw?.store_id != null ? String(raw.store_id) : '',
      name: raw?.name ?? '',
      categoryId:
        raw?.category_id != null
          ? String(raw.category_id)
          : raw?.category_details?.id != null
            ? String(raw.category_details.id)
            : '',
      category: raw?.category ?? raw?.category_details?.name ?? '',
      subCategoryId: '',
      subCategory: raw?.sub_category ?? '',
      extraCategoryIds: extraCategoryIdsFromApi(raw),
      sizes: normalizeSizesFromApi(raw?.size),
      colors: normalizeColorsFromApi(raw?.colors),
      imageFiles: [],
      description: raw?.description ?? '',
      price:
        standardVariantPriceRef.current ?? (raw?.price != null ? String(raw.price) : ''),
      isOffer: Boolean(raw?.is_offer),
      newPrice: raw?.new_price != null ? String(raw.new_price) : '',
      isActive: Boolean(raw?.is_active ?? true),
      videoFile: null,
    })
  }, [raw, id])

  useEffect(() => {
    if (!raw) return
    if (categories.length === 0) return
    // Category data can arrive after the product. Resolve it once, then preserve user edits when
    // product queries are invalidated by image/variant actions or background refetches.
    if (hydratedCategoryProductIdRef.current === id) return
    const rawCategoryId = raw?.category_id ?? raw?.category_details?.id ?? null
    const asCategory = findCategoryMatch(categories, rawCategoryId)
    const asSubcategory =
      asCategory == null ? findSubcategoryMatch(subcategories, '', rawCategoryId) : null

    const fallbackCategoryByName = findCategoryMatch(categories, raw?.category)
    const fallbackSubByName = findSubcategoryMatch(
      subcategories,
      fallbackCategoryByName?.id ?? '',
      raw?.sub_category,
    )

    const nextCategoryId =
      asCategory?.id ??
      asSubcategory?.categoryId ??
      fallbackCategoryByName?.id ??
      fallbackSubByName?.categoryId ??
      ''
    const nextCategoryName =
      categories.find((c) => String(c.id) === String(nextCategoryId))?.name ??
      fallbackCategoryByName?.name ??
      (raw?.category != null
        ? String(raw.category).trim()
        : raw?.category_details?.parent?.name != null
          ? String(raw.category_details.parent.name).trim()
          : '')

    const subcategoryFromId =
      asSubcategory != null ? findSubcategoryMatch(subcategories, nextCategoryId, asSubcategory.id) : null
    const subcategoryMatch =
      subcategoryFromId ??
      findSubcategoryMatch(
        subcategories,
        nextCategoryId,
        raw?.sub_category ?? raw?.category_details?.name,
      )
    const nextSubCategoryId = subcategoryMatch?.id ?? ''
    const nextSubCategoryName =
      subcategoryMatch?.name ??
      (raw?.sub_category != null
        ? String(raw.sub_category).trim()
        : raw?.category_details?.depth > 0 && raw?.category_details?.name != null
          ? String(raw.category_details.name).trim()
          : '')
    setForm((prev) => ({
      ...prev,
      categoryId: nextCategoryId,
      category: nextCategoryName,
      subCategoryId: nextSubCategoryId,
      subCategory: nextSubCategoryName,
    }))
    hydratedCategoryProductIdRef.current = id
  }, [categories, subcategories, raw, id])

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitInFlightRef.current) return
    const missing = firstErrorField(productFormErrors(form, { mode: 'edit' }))
    if (missing) {
      setShowErrors(true)
      message.error(t('products.form.fixRequired'))
      focusProductField(missing)
      return
    }
    // Refuse to save while the existing variants haven't successfully loaded — without them in
    // `variantRows`, the create/delete diffing below treats the product as having zero variants
    // and would recreate every color/size combo instead of updating the real ones. See the
    // matching guard in the variants-load effect above.
    if (!variantsUiReady) {
      message.error(t('products.variants.loadFailedCannotSave'))
      return
    }
    // Category (like store/price on create) is optional — omitted from the PUT payload when
    // unset, so a product can stay category-less across edits until someone fills it in.

    // When a legacy `standard` placeholder row gains a real color/size, it's edited in place via
    // PATCH (the backend supports a full attribute replacement, which is exactly what this needs)
    // rather than deleted and recreated — a delete permanently destroys every image already
    // uploaded to that variant (VariantImage cascades on variant delete), with no way back.
    //
    // Per-row cleanup only — does NOT auto-generate the full color × size grid. See
    // normalizeVariantRowAttributes's doc: forcing every combination on save recreated any combo
    // the admin had deliberately deleted, and created combos nobody asked for.
    const standardizedVariantRows = normalizeVariantRowAttributes(variantRows, form.sizes)
    const defaultedVariantRows = withDefaultedVariantPrices(standardizedVariantRows, form.price)
    const incompleteVariants = getIncompleteVariantRows(defaultedVariantRows)
    if (incompleteVariants.length > 0) {
      message.error(t('products.variants.priceRequiredForRow'))
      scrollToProductSection('variants')
      return
    }
    const validVariants = getValidVariantRowsForSave(defaultedVariantRows)
    const remainingPersistedVariantIds = new Set(
      variantRows.filter((row) => row.variantId != null).map((row) => Number(row.variantId)),
    )
    const hasActiveVariantAfterSave =
      variantRows.some((row) => row.variantId != null && isActiveVariantRow(row)) ||
      validVariants.some((row) => row.variantId == null && isActiveVariantRow(row))
    if (findDuplicateVariantCombo(validVariants)) {
      message.error(t('products.variants.duplicateCombo'))
      scrollToProductSection('variants')
      return
    }
    if (validVariants.some(isVariantOfferPriceMissing)) {
      message.error(t('products.variants.offerPriceRequired'))
      scrollToProductSection('variants')
      return
    }
    const optionsError = validVariants
      .map((row) => validateCustomAttributes(row.customAttributes))
      .find(Boolean)
    if (optionsError) {
      message.error(t(OPTION_ERROR_MESSAGE_KEYS[optionsError]))
      scrollToProductSection('variants')
      return
    }
    if (validVariants.length > 0 && !hasActiveVariantAfterSave) {
      message.error(t('products.variants.lastActiveRequired'))
      scrollToProductSection('variants')
      return
    }

    try {
      submitInFlightRef.current = true
      setProductSaving(true)
      // Server data only — never fall back to form state here. A form-derived baseline trivially
      // equals whatever the form currently holds (it was hydrated from the same form), so
      // "unchanged" would always be true and a first-time category pick would get silently
      // omitted from the save instead of actually being set.
      const baselineCategoryId = raw?.category_id ?? raw?.category_details?.id ?? null
      const updateOptions = {
        baselineCategoryId,
        baselineCategoryIds: Array.isArray(raw?.category_ids) ? raw.category_ids : [],
        hasVariants: validVariants.length > 0,
      }
      const editPending = pendingChanges != null
      try {
        await productService.updateProduct(id, buildProductUpdatePayload(form, updateOptions), {
          editPending,
        })
      } catch (err) {
        const detail = String(err?.message ?? '')
        if (!detail.includes('pricing is managed by variants')) throw err
        await productService.updateProduct(
          id,
          buildProductUpdatePayload(form, {
            ...updateOptions,
            hasVariants: true,
          }),
          { editPending },
        )
      }
      const files = Array.isArray(form.imageFiles) ? form.imageFiles : []
      if (files.length > 0) {
        try {
          await productService.uploadProductImages(id, files)
        } catch (err) {
          message.warning(err?.message ?? t('products.edit.imageUploadWarn'))
        }
      }
      if (form.videoFile instanceof File) {
        try {
          setVideoUploading(true)
          await productService.uploadProductVideo(id, form.videoFile)
        } catch (err) {
          message.warning(err?.message ?? t('products.edit.videoUploadWarn'))
        } finally {
          setVideoUploading(false)
        }
      }

      const warnImage = (imgErr) =>
        message.warning(imgErr?.message ?? t('products.variants.imageUploadWarn'))
      // Every variant change in one request, all or nothing (creates, edits, and the saved
      // variants removed from the table). The server checks duplicates and the last active
      // variant on the final result.
      const { payload, createRows } = buildVariantBatch(validVariants, {
        keptIds: [...remainingPersistedVariantIds],
        serverIds: serverVariantIdsRef.current,
        baseline: initialVariantFingerprintsRef.current,
      })
      if (!isEmptyVariantBatch(payload)) {
        const result = await productService.saveProductVariantsBatch(id, payload)
        await productService.uploadBatchVariantImages(id, createRows, result?.created, warnImage)
      }
      // Images never travel in the batch body: new ones on variants that already existed go up
      // through the dedicated per-variant endpoint.
      for (const row of validVariants) {
        const files = Array.isArray(row.imageFiles) ? row.imageFiles : []
        if (row.variantId == null || files.length === 0) continue
        try {
          await productService.uploadProductVariantImages(id, row.variantId, files)
        } catch (imgErr) {
          warnImage(imgErr)
        }
      }

      // Mark all product caches stale without refetching the edit page immediately before it
      // unmounts. The destination list fetches once when it becomes active.
      await queryClient.invalidateQueries({
        queryKey: queryKeys.products.root,
        refetchType: 'none',
      })
      await queryClient.invalidateQueries({ queryKey: queryKeys.moderationQueue.root })
      markClean()
      navigate(productsReturnTo, { state: location.state })
    } catch (err) {
      const detail = String(err?.message ?? '')
      if (detail.includes('no field "category"') || detail.includes("no field 'category'")) {
        message.error(t('products.edit.backendCategorySchemaError'))
      } else if (detail.includes('pricing is managed by variants')) {
        message.error(t('products.edit.variantPricingManagedByApi'))
      } else if (
        detail.includes('Cannot delete the last active variant of a product') ||
        detail.includes('لا يمكن حذف آخر نوع نشط')
      ) {
        message.error(t('products.variants.lastActiveRequired'))
      } else {
        message.error(detail || t('products.variants.syncErr'))
      }
    } finally {
      submitInFlightRef.current = false
      setProductSaving(false)
    }
  }

  if (productQuery.isLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spin size="large" />
      </div>
    )
  }

  const loadError = productQuery.error?.message ?? null
  if (loadError || productQuery.isError) {
    return (
      <div className="space-y-4">
        <Alert type="error" title={loadError || t('products.edit.loadError')} showIcon />
        <Button as={Link} variant="ghost" to={productsReturnTo}>
          {t('products.edit.back')}
        </Button>
      </div>
    )
  }

  const errors = productFormErrors(form, { mode: 'edit' })
  const statuses = productSectionStatuses({
    form,
    mode: 'edit',
    imageCount: existingImages.length + (Array.isArray(form.imageFiles) ? form.imageFiles.length : 0),
    variantCount: variantRows.length,
    variantsIncomplete:
      getIncompleteVariantRows(
        withDefaultedVariantPrices(normalizeVariantRowAttributes(variantRows, form.sizes), form.price),
      ).length > 0,
  })
  // The section the product is in, from its store: shown read-only above the form (owner, 2026-12-17).
  const productStore = stores.find((s) => String(s?.id) === String(form.storeId))
  const productServiceInfo = productStore ? productServiceByKey(storeServiceKey(productStore.storeType)) : null

  return (
    <div className="space-y-6">
      {productServiceInfo ? <ProductServiceBar service={productServiceInfo} mode="edit" /> : null}
      {storesError ? <Alert type="warning" title={storesError} showIcon className="mb-2" /> : null}

      {pendingChanges ? (
        <Alert type="info" title={t('products.edit.pendingEditNotice')} showIcon />
      ) : null}

      <form onSubmit={handleSubmit} noValidate>
          <ProductEditorForm
            stores={stores}
            storesLoading={storesLoading}
            storeSelectLocked
            form={form}
            setForm={setForm}
            onUserEdit={markDirty}
            errors={showErrors ? errors : {}}
            statuses={statuses}
            indexHeading={t('products.edit.title', { id })}
            categories={pickerCategories}
            subcategories={pickerSubcategories}
            categoriesLoading={categoriesLoading}
            categoriesError={categoriesError}
            existingImages={existingImages}
            productId={id}
            descriptionResetKey={`${id ?? 'new'}:${descriptionResetTick}`}
            onRemoveExistingImage={handleRemoveExistingImage}
            onRemoveAllExistingImages={handleRemoveAllExistingImages}
            removingImageIds={removingImageIds}
            removeAllBusy={removeAllBusy}
            onSetFeaturedImage={handleSetFeaturedImage}
            settingFeaturedId={settingFeaturedId}
            variantPricingManaged={variantPricingManaged}
            onPriceChange={(value) => {
              priceEditedRef.current = true
              setVariantRows((rows) =>
                rows.map((row) =>
                  isStandardPriceVariantRow(row) ? { ...row, price: value } : row,
                ),
              )
            }}
            videoUploading={videoUploading}
            variantsAnchorRef={variantsAnchorRef}
            variantsSlot={
              variantsQuery.isError ? (
                <div className="space-y-3 py-4">
                  <Alert
                    type="error"
                    title={t('products.variants.loadError')}
                    description={t('products.variants.loadFailedHint')}
                    showIcon
                  />
                  <Button type="button" variant="ghost" onClick={() => variantsQuery.refetch()}>
                    {t('shared.retry')}
                  </Button>
                </div>
              ) : !variantsUiReady ? (
                <div className="flex justify-center py-12">
                  <Spin />
                </div>
              ) : (
                <ProductVariantsBuilder
                  variantRows={variantRows}
                  setVariantRows={setVariantRowsByUser}
                  basePrice={form.price}
                  declaredColors={Array.isArray(form.colors) ? form.colors : []}
                  declaredSizes={Array.isArray(form.sizes) ? form.sizes : []}
                  onDeclaredOptionsChange={({ colors, sizes }) => {
                    setForm((prev) => ({ ...prev, colors, sizes }))
                    markDirty()
                  }}
                  // PATCH .../variants/{id} replaces `attributes` wholesale, so options stay
                  // editable on saved variants; the batch sends each changed row's full set.
                  productId={id}
                  onRemoveVariantImage={handleRemoveVariantImage}
                  onCommitStatus={handleCommitVariantStatus}
                />
              )
            }
          >
            <Button
              type="button"
              variant="ghost"
              as={Link}
              to={productsReturnTo}
              state={location.state}
              className="me-auto"
            >
              {t('products.edit.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={
                productSaving || videoUploading || !variantsUiReady || categoriesLoading
              }
            >
              {productSaving || videoUploading ? t('products.edit.saving') : t('products.edit.submit')}
            </Button>
          </ProductEditorForm>
      </form>
    </div>
  )
}
