// View: create product (POST /api/products/). The section comes first (owner, 2026-12-17:
// «اختار القسم أول»): without `?service=` the page shows the four sections; with it, the form
// lists that section's stores only. `?storeId=` (a store's own page) locks the form on that store.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { Alert, Spin, message } from 'antd'
import * as productService from '../../services/productService.js'
import { useProductsViewModel } from '../../viewmodels/useProductsViewModel'
import { useCategoriesViewModel } from '../../viewmodels/useCategoriesViewModel.js'
import { useAuthStore, isAdminRole, isSellerRole } from '../../store/authStore.js'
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
import { isOfferNotBelowPrice } from '../../utils/variantBuilder.js'
import {
  categoriesForProductPicker,
  categoryScopeForStoreId,
  subcategoriesForProductPicker,
} from '../../utils/categoryPicker.js'
import { storesListQuery } from '../../query/fetchers/storesList.js'
import {
  productCreatePath,
  productServiceByKey,
  productsListPath,
  storesForService,
} from '../../constants/services.js'
import { ProductServicePicker } from '../../components/products/ProductServicePicker.jsx'
import { ProductServiceBar, ProductServiceBreadcrumb } from '../../components/products/ProductServiceBar.jsx'
import {
  firstErrorField,
  focusProductField,
  formForNextProduct,
  productFormErrors,
  productSectionStatuses,
  scrollProductPageToTop,
  scrollToProductSection,
  variantRowsChangedBeyondStatus,
  writeLastServiceStore,
} from './productFormSections.js'
import {
  formWithoutSection,
  initialStoreForService,
  resolveCreateService,
  serviceCards,
} from './productServiceStep.js'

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
  const isSeller = Boolean(user && isSellerRole(user.role))
  const [searchParams, setSearchParams] = useSearchParams()
  const { createProduct, error } = useProductsViewModel({ fetchOnMount: false })
  // From the click until the images, the video and the variants are saved too: with the product
  // alone created, a second click made the product twice.
  const [saving, setSaving] = useState(false)
  const submitInFlightRef = useRef(false)

  const storesQuery = useQuery(storesListQuery())

  const stores = useMemo(
    () => (Array.isArray(storesQuery.data) ? storesQuery.data : []),
    [storesQuery.data],
  )
  const storesLoading = storesQuery.isFetching
  const storesReady = !storesQuery.isPending
  const storesError = storesQuery.error?.message ?? null
  // «استثناء من نسبة التطبيق» is the admin's alone: for anyone else it stays null and hidden.
  const blankForm = () => ({
    ...emptyForm(),
    feeExempt: isAdminRole(user?.role) ? false : null,
  })
  const [form, setRawForm] = useState(blankForm)

  const { service, lockedStoreId, canChange } = resolveCreateService({
    requestedService: searchParams.get('service'),
    requestedStoreId: searchParams.get('storeId'),
    stores,
    isSeller,
  })
  const serviceInfo = productServiceByKey(service)
  const sectionStores = useMemo(() => storesForService(stores, service), [stores, service])

  // Leaving a section empties what belongs to it, the store and the categories; the name, price,
  // description, images and variants stay (owner, 2026-12-17). Adjusted while rendering, so the
  // form never shows a store of the section it left.
  const [formService, setFormService] = useState(service)
  if (formService !== service) {
    setFormService(service)
    if (formService != null) setRawForm(formWithoutSection)
  }

  // Only the chosen store's section is offered (store / restaurant / pharmacy / mall), so a
  // restaurant's product cannot land in a store category. This does not wait for the
  // backend's `category_scope_enforced` switch: that one decides what the server refuses,
  // not what is worth offering. With no store yet, the pickers wait for one.
  const scopeForStoreId = useCallback(
    (storeId) => categoryScopeForStoreId(stores, storeId),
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
  // «تغيير القسم» and the browser's back button both leave `?service=`: with unsaved work, ask.
  const { markDirty, markClean } = useUnsavedChangesGuard({
    searchKeys: ['service'],
    searchChangeDialog: {
      title: t('services.change.title'),
      content: t('services.change.content'),
      okText: t('services.change.ok'),
    },
  })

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
    // The section's first store, before any category -- nothing for `setForm` to drop: the locked
    // one, the section's only store, or the one this section's last product went to.
    if (!service || !storesReady) return
    const storeId = initialStoreForService({ service, stores, lockedStoreId })
    if (storeId) setRawForm((prev) => (prev.storeId ? prev : { ...prev, storeId }))
  }, [service, stores, lockedStoreId, storesReady])

  const changeService = useCallback(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('service')
      next.delete('storeId')
      return next
    })
  }, [setSearchParams])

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
    if (submitInFlightRef.current) return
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
    // The server refuses it, but only once the product exists: the typed variants were lost.
    if (validVariants.some(isOfferNotBelowPrice)) {
      message.error(t('products.builder.offerNotBelow'))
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

    submitInFlightRef.current = true
    setSaving(true)
    try {
      const created = await createProduct(form, { hasVariants: validVariants.length > 0 })
      const pid = created?.id
      if (pid != null) {
        // The product exists now: leaving (to the list or to fix its variants) loses nothing.
        markClean()
        if (service) writeLastServiceStore(service, form.storeId)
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
          setRawForm((prev) => formForNextProduct(prev, blankForm()))
          setVariantRows([])
          setShowErrors(false)
          setDescriptionResetTick((tick) => tick + 1)
          scrollProductPageToTop()
          return
        }
        // Where the new product is listed: its section's tab, on its store.
        navigate(productsListPath({ service, storeId: form.storeId }))
      } else {
        navigate('/products')
      }
    } catch {
      // Error surfaced via Alert, at the top of the page.
      scrollProductPageToTop()
    } finally {
      submitInFlightRef.current = false
      setSaving(false)
    }
  }

  // The section depends on the stores (a seller's, a linked store's): wait for them once.
  if (!storesReady) {
    return (
      <div className="flex justify-center py-24">
        <Spin size="large" />
      </div>
    )
  }

  if (!serviceInfo) {
    const { cards, otherCount } = serviceCards(stores, { isSeller })
    return (
      <div className="space-y-6">
        {storesError ? <Alert type="warning" title={storesError} showIcon /> : null}
        <ProductServicePicker
          cards={cards}
          otherCount={otherCount}
          hrefFor={(key) => productCreatePath({ service: key })}
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <ProductServiceBreadcrumb service={serviceInfo} />
        <ProductServiceBar service={serviceInfo} onChange={canChange ? changeService : undefined} />
      </div>
      {storesError ? <Alert type="warning" title={storesError} showIcon /> : null}
      {error ? <Alert type="error" title={error} showIcon /> : null}

      <form onSubmit={handleSubmit} noValidate>
          <ProductEditorForm
            stores={sectionStores}
            storesLoading={storesLoading}
            storeSelectLocked={lockedStoreId != null}
            storeLockedHint={lockedStoreId != null ? t('products.editor.storeFromLink') : undefined}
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
