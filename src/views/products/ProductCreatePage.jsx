// View: create product (POST /api/products/).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, Link } from 'react-router-dom'
import { Alert, message } from 'antd'
import * as storeService from '../../services/storeService.js'
import * as productService from '../../services/productService.js'
import { queryKeys } from '../../query/queryKeys.js'
import { useProductsViewModel } from '../../viewmodels/useProductsViewModel'
import { useCategoriesViewModel } from '../../viewmodels/useCategoriesViewModel.js'
import { useAuthStore, isSellerRole } from '../../store/authStore.js'
import { Button } from '../../components/ui/Button'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard.js'
import { ProductEditorForm } from './ProductEditorForm.jsx'
import { ProductVariantsBuilder } from '../../components/products/ProductVariantsBuilder.jsx'
import {
  getValidVariantRowsForSave,
  getIncompleteVariantRows,
  withDefaultedVariantPrices,
  normalizeVariantRowAttributes,
  findDuplicateVariantCombo,
  buildVariantBatch,
  isVariantOfferPriceMissing,
  validateCustomAttributes,
  OPTION_ERROR_MESSAGE_KEYS,
} from '../../utils/productVariants.js'
import {
  categoriesForProductPicker,
  categoryScopeForStoreType,
  subcategoriesForProductPicker,
} from '../../utils/categoryPicker.js'
import {
  firstErrorField,
  focusProductField,
  formForNextProduct,
  productFormErrors,
  productSectionStatuses,
  readLastProductStore,
  scrollProductPageToTop,
  scrollToProductSection,
  variantRowsChangedBeyondStatus,
  writeLastProductStore,
} from './productFormSections.js'

function emptyForm() {
  return {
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
  }
}

export function ProductCreatePage() {
  const { t } = useTranslation('pages')
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const { createProduct, saving, error } = useProductsViewModel({ fetchOnMount: false })

  const storesQuery = useQuery({
    queryKey: queryKeys.stores.all(),
    queryFn: () => storeService.listStores(),
  })

  const stores = useMemo(
    () => (Array.isArray(storesQuery.data) ? storesQuery.data : []),
    [storesQuery.data],
  )
  const storesLoading = storesQuery.isFetching
  const storesError = storesQuery.error?.message ?? null
  const [form, setRawForm] = useState(emptyForm)

  // Only the chosen store's section is offered (store / restaurant / pharmacy / mall), so a
  // restaurant's product cannot land in a store category. This does not wait for the
  // backend's `category_scope_enforced` switch: that one decides what the server refuses,
  // not what is worth offering. With no store yet, the pickers wait for one.
  const scopeForStoreId = useCallback(
    (storeId) => {
      const store = stores.find((s) => String(s?.id) === String(storeId))
      return categoryScopeForStoreType(store?.store_type)
    },
    [stores],
  )
  const categoryScope = scopeForStoreId(form.storeId)
  const categoriesNeedStore = !form.storeId

  // Switching to a store in another section drops the chosen category: it would no longer
  // be offered, and the backend refuses it.
  const setForm = useCallback(
    (update) =>
      setRawForm((prev) => {
        const next = typeof update === 'function' ? update(prev) : update
        if (
          next.storeId !== prev.storeId &&
          scopeForStoreId(next.storeId) !== scopeForStoreId(prev.storeId)
        ) {
          return {
            ...next,
            categoryId: '',
            category: '',
            subCategoryId: '',
            subCategory: '',
            extraCategoryIds: [],
          }
        }
        return next
      }),
    [scopeForStoreId],
  )

  const {
    categories,
    subcategories,
    loading: categoriesLoading,
    error: categoriesError,
  } = useCategoriesViewModel({ scope: categoryScope, enabled: !categoriesNeedStore })

  const pickerCategories = useMemo(
    () => categoriesForProductPicker(categories, {}),
    [categories],
  )
  const pickerSubcategories = useMemo(
    () => subcategoriesForProductPicker(subcategories, categories, {}),
    [subcategories, categories],
  )

  const [variantRows, setVariantRows] = useState([])
  const [videoUploading, setVideoUploading] = useState(false)
  const validVariantRows = getValidVariantRowsForSave(variantRows)
  const variantPricingManaged = validVariantRows.length > 0
  // Required fields show their message once a save was tried, then update as they are filled.
  const [showErrors, setShowErrors] = useState(false)
  // Remounts the description editor when «حفظ وإضافة منتج تاني» empties the form.
  const [descriptionResetTick, setDescriptionResetTick] = useState(0)
  const { markDirty, markClean } = useUnsavedChangesGuard()

  // The builder only changes rows when the user does something, so every change but a status
  // switch counts as unsaved work.
  const setVariantRowsByUser = useCallback(
    (update) =>
      setVariantRows((prev) => {
        const next = typeof update === 'function' ? update(prev) : update
        if (variantRowsChangedBeyondStatus(prev, next)) markDirty()
        return next
      }),
    [markDirty],
  )

  useEffect(() => {
    // The first pick, before any category -- nothing for `setForm` to drop. A seller with one
    // store gets it; otherwise the store the last new product went to, if it is still listed.
    let storeId = null
    if (user && isSellerRole(user.role) && stores.length === 1 && stores[0]?.id != null) {
      storeId = String(stores[0].id)
    } else {
      const last = readLastProductStore()
      if (last && stores.some((s) => String(s?.id) === last)) storeId = last
    }
    if (storeId) setRawForm((prev) => (prev.storeId ? prev : { ...prev, storeId }))
  }, [user, stores])

  const errors = productFormErrors(form, { mode: 'create' })
  const variantsIncomplete = useMemo(
    () =>
      getIncompleteVariantRows(
        withDefaultedVariantPrices(normalizeVariantRowAttributes(variantRows, form.sizes), form.price),
      ).length > 0,
    [variantRows, form.sizes, form.price],
  )
  const statuses = productSectionStatuses({
    form,
    mode: 'create',
    imageCount: Array.isArray(form.imageFiles) ? form.imageFiles.length : 0,
    variantCount: variantRows.length,
    variantsIncomplete,
  })

  async function handleSubmit(event) {
    event.preventDefault()
    // «حفظ وإضافة منتج تاني» submits with intent=another: same save, then an empty form for the
    // next product (same store and categories) instead of going back to the list.
    const addAnother = event.nativeEvent?.submitter?.value === 'another'
    // The store and the name are required: the API's ProductCreateSchema requires store_id and
    // name, so a missing store is said under its field rather than by the server after a round
    // trip (owner, 2026-12-14). Category, price, images, etc. can still all come later.
    const missing = firstErrorField(errors)
    if (missing) {
      setShowErrors(true)
      message.error(t('products.form.fixRequired'))
      focusProductField(missing)
      return
    }

    // Per-row cleanup only — does NOT auto-generate the full color × size grid. See
    // normalizeVariantRowAttributes's doc: forcing every combination on save recreated any
    // combo the admin had deliberately deleted, and created combos nobody asked for.
    const standardizedVariantRows = normalizeVariantRowAttributes(variantRows, form.sizes)
    const defaultedVariantRows = withDefaultedVariantPrices(standardizedVariantRows, form.price)
    const incompleteVariants = getIncompleteVariantRows(defaultedVariantRows)
    if (incompleteVariants.length > 0) {
      message.error(t('products.variants.priceRequiredForRow'))
      scrollToProductSection('variants')
      return
    }
    const validVariants = getValidVariantRowsForSave(defaultedVariantRows)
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

    try {
      const created = await createProduct(form, { hasVariants: validVariants.length > 0 })
      const pid = created?.id
      if (pid != null) {
        // The product exists now: leaving (to the list or to fix its variants) loses nothing.
        markClean()
        writeLastProductStore(form.storeId)
      }
      const files = Array.isArray(form.imageFiles) ? form.imageFiles : []
      if (pid != null && files.length > 0) {
        try {
          await productService.uploadProductImages(pid, files, {
            featuredIndex: files.length === 1 ? 0 : undefined,
          })
        } catch (err) {
          message.warning(err?.message ?? t('products.create.imageUploadWarn'))
        }
      }
      if (pid != null && form.videoFile instanceof File) {
        try {
          setVideoUploading(true)
          await productService.uploadProductVideo(pid, form.videoFile)
        } catch (err) {
          message.warning(err?.message ?? t('products.create.videoUploadWarn'))
        } finally {
          setVideoUploading(false)
        }
      }
      if (pid != null && validVariants.length > 0) {
        try {
          // Every variant in one request, all or nothing: 75 combinations used to be 75 requests,
          // and a dropped connection halfway left the product with half its variants.
          const { payload, createRows } = buildVariantBatch(validVariants)
          const result = await productService.saveProductVariantsBatch(pid, payload)
          // Variant images only attach through the dedicated per-variant endpoint, which needs
          // the variant to exist; `created` comes back in the order the rows were sent.
          await productService.uploadBatchVariantImages(pid, createRows, result?.created, (err) =>
            message.warning(err?.message ?? t('products.variants.imageUploadWarn')),
          )
        } catch (err) {
          message.error(err?.message ?? t('products.variants.syncErr'))
          navigate(`/products/${pid}/edit`)
          return
        }
      }
      if (pid != null) {
        message.success(
          validVariants.length > 0 ? t('products.create.createdWithVariantsHint') : t('products.create.success'),
        )
        if (addAnother) {
          setRawForm((prev) => formForNextProduct(prev, emptyForm()))
          setVariantRows([])
          setShowErrors(false)
          setDescriptionResetTick((tick) => tick + 1)
          scrollProductPageToTop()
          return
        }
        navigate('/products')
      } else {
        navigate('/products')
      }
    } catch {
      // Error surfaced via Alert, at the top of the page.
      scrollProductPageToTop()
    }
  }

  return (
    <div className="space-y-6">
      {storesError ? <Alert type="warning" title={storesError} showIcon /> : null}
      {error ? <Alert type="error" title={error} showIcon /> : null}

      <form onSubmit={handleSubmit} noValidate>
          <ProductEditorForm
            stores={stores}
            storesLoading={storesLoading}
            form={form}
            setForm={setForm}
            onUserEdit={markDirty}
            errors={showErrors ? errors : {}}
            statuses={statuses}
            indexHeading={t('products.create.title')}
            descriptionResetKey={`new:${descriptionResetTick}`}
            categories={pickerCategories}
            subcategories={pickerSubcategories}
            categoriesLoading={categoriesLoading}
            categoriesError={categoriesError}
            categoriesNeedStore={categoriesNeedStore}
            variantPricingManaged={variantPricingManaged}
            videoUploading={videoUploading}
            variantsSlot={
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
              />
            }
          >
            <Button type="button" variant="ghost" as={Link} to="/products" className="me-auto" data-save-bar-optional>
              {t('products.create.cancel')}
            </Button>
            <Button type="submit" name="intent" value="another" variant="secondary" disabled={saving}>
              {t('products.form.saveAndAddAnother')}
            </Button>
            <Button type="submit" name="intent" value="save" disabled={saving}>
              {saving || videoUploading ? t('shared.creating') : t('products.create.submit')}
            </Button>
          </ProductEditorForm>
      </form>
    </div>
  )
}
