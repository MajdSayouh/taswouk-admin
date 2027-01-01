// View: stores — toolbar + column filter dropdowns, left-aligned.
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { Table, Tag, Space, Alert, Spin, Select, Switch, message, Button as AntButton } from 'antd'
import { PushpinFilled, ShopOutlined } from '@ant-design/icons'
import { useStoresViewModel } from '../../viewmodels/useStoresViewModel'
import { DashboardTableToolbar } from '../../components/tables/DashboardTableToolbar.jsx'
import { ColumnTextFilterDropdown } from '../../components/tables/ColumnTextFilterDropdown.jsx'
import { TableRowActions } from '../../components/tables/TableRowActions.jsx'
import { DashboardAddLinkButton } from '../../components/tables/DashboardAddButton.jsx'
import { buildDashboardPagination, DASHBOARD_TABLE_PROPS } from '../../components/tables/tableDefaults.js'
import {
  matchesYesNoTriState,
  rowMatchesSearch,
} from '../../utils/tableFilters.js'
import { SellerLink } from '../../components/sellers/SellerLink.jsx'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { TruncatedTextCell } from '../../components/tables/TruncatedTextCell.jsx'
import { excludeStoreTypes, filterStoresByType } from '../../utils/storeFilters.js'
import { matchesLocationFilter, needsStoreLocation } from '../../utils/storeLocation.js'
import { resolvePublicMediaUrl } from '../../utils/mediaUrl.js'
import { isAdminRole, useAuthStore } from '../../store/authStore.js'
import { storeSection, typesWithOwnSection } from './storeSections.js'
import { formatPreparationRange } from './preparationRange.js'
import { sumProductCounts } from '../../utils/storeProductCounts.js'
import { storeProductPaths } from '../../constants/services.js'
import { formatRelativeTime } from '../../utils/relativeTime.js'
import { STORE_SORTS, parseStoreSort, sortStores } from './storeSort.js'

const DEFAULT_PAGE_SIZE = 10

// Every `store_type` the backend can return. `mall` rows exist before the cut-over too
// (a mall's store copy), so the filter offers it regardless of /api/features.
const STORE_TYPE_FILTER_OPTIONS = ['global', 'syrian', 'restaurant', 'pharmacy', 'mall']

const STORE_TYPE_TAG_COLORS = { restaurant: 'orange', pharmacy: 'green', mall: 'purple' }

/** `?type=mall` (the legacy mall routes redirect here with it) → type filter. */
function typeFilterFromParams(searchParams, options) {
  const value = searchParams.get('type')
  return options.includes(value) ? value : 'all'
}

function TriStateColumnFilter({ options, value, onApply, confirm }) {
  const { t } = useTranslation('pages')
  const [local, setLocal] = useState(value || [])
  useEffect(() => {
    setLocal(value || [])
  }, [value])
  return (
    <div className="p-2 w-52" onKeyDown={(e) => e.stopPropagation()}>
      <Select
        mode="multiple"
        allowClear
        placeholder={t('shared.textFilter')}
        className="w-full mb-2"
        value={local}
        onChange={setLocal}
        options={options}
      />
      <Space className="w-full justify-end">
        <AntButton
          size="small"
          type="primary"
          onClick={() => {
            onApply(local.length ? local : null)
            confirm()
          }}
        >
          {t('shared.apply')}
        </AntButton>
        <AntButton
          size="small"
          onClick={() => {
            setLocal([])
            onApply(null)
            confirm()
          }}
        >
          {t('shared.reset')}
        </AntButton>
      </Space>
    </div>
  )
}

function StoreActiveSwitch({ row, mutation }) {
  const { t } = useTranslation('pages')
  const [checked, setChecked] = useState(row.isActive)
  useEffect(() => {
    setChecked(row.isActive)
  }, [row.id, row.isActive])
  const pending =
    mutation.isPending &&
    mutation.variables != null &&
    String(mutation.variables.storeId) === String(row.id)
  return (
    <Switch
      checked={checked}
      loading={pending}
      disabled={pending}
      onChange={async (next) => {
        const prev = checked
        setChecked(next)
        try {
          await mutation.mutateAsync({ storeId: row.id, isActive: next })
        } catch (err) {
          setChecked(prev)
          message.error(err?.message ?? t('stores.list.activeUpdateErr'))
        }
      }}
    />
  )
}

function StoreBrandSwitch({ row, mutation }) {
  const { t } = useTranslation('pages')
  const [checked, setChecked] = useState(row.isBrand)
  useEffect(() => {
    setChecked(row.isBrand)
  }, [row.id, row.isBrand])
  const pending =
    mutation.isPending &&
    mutation.variables != null &&
    String(mutation.variables.storeId) === String(row.id)
  return (
    <Switch
      checked={checked}
      loading={pending}
      disabled={pending}
      onChange={async (next) => {
        const prev = checked
        setChecked(next)
        try {
          await mutation.mutateAsync({ storeId: row.id, isBrand: next })
        } catch (err) {
          setChecked(prev)
          message.error(err?.message ?? t('stores.list.brandUpdateErr'))
        }
      }}
    />
  )
}

export function StoresListPage({ section: sectionType = null, mallMode = false }) {
  const { t } = useTranslation('pages')
  const section = storeSection(sectionType)
  const sectionMode = section.storeType != null
  const user = useAuthStore((s) => s.user)
  const isAdmin = Boolean(user && isAdminRole(user.role))
  // Restaurants and pharmacies have their own pages (admins only), so the
  // general stores page leaves them out instead of listing them twice.
  const excludedTypes = useMemo(
    () => (sectionMode || mallMode ? [] : typesWithOwnSection(isAdmin)),
    [sectionMode, mallMode, isAdmin],
  )
  const typeFilterOptions = useMemo(
    () => STORE_TYPE_FILTER_OPTIONS.filter((value) => !excludedTypes.includes(value)),
    [excludedTypes],
  )
  const {
    stores,
    loading,
    error,
    fetchStores,
    deleteStore,
    setStoreActiveMutation,
    setStoreBrandMutation,
  } = useStoresViewModel()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState(/** @type {'all' | 'yes' | 'no'} */ ('all'))
  const [brandFilter, setBrandFilter] = useState(/** @type {'all' | 'yes' | 'no'} */ ('all'))
  // «بلا موقع» lists the stores the customer app's nearby screen cannot show.
  const [locationFilter, setLocationFilter] = useState(/** @type {'all' | 'yes' | 'no'} */ ('all'))
  // Kept in the URL rather than in state, so a redirect from /malls lands filtered and
  // the filter survives a reload or a shared link.
  const [searchParams, setSearchParams] = useSearchParams()
  const typeFilter = typeFilterFromParams(searchParams, typeFilterOptions)
  function setTypeFilter(next) {
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev)
        if (next === 'all') params.delete('type')
        else params.set('type', next)
        return params
      },
      { replace: true },
    )
  }
  // «الترتيب» — admins only: a seller's own list has no order counts. In the URL like the
  // type filter, so it survives a reload and a shared link.
  const sort = isAdmin ? parseStoreSort(searchParams.get('sort')) : null
  function setSort(next) {
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev)
        params.set('sort', next)
        return params
      },
      { replace: true },
    )
  }
  const [deletingId, setDeletingId] = useState(null)

  const [colOwnerId, setColOwnerId] = useState('')
  const [colOwnerEmail, setColOwnerEmail] = useState('')
  const [colPhone, setColPhone] = useState('')
  const [colAddress, setColAddress] = useState('')
  const [colDesc, setColDesc] = useState('')
  const [colStoreName, setColStoreName] = useState('')
  /** @type {string[] | null} */
  const [colActive, setColActive] = useState(null)
  /** @type {string[] | null} */
  const [colBrand, setColBrand] = useState(null)

  const scopedType = section.storeType ?? (mallMode ? 'mall' : null)
  const scopedStores = useMemo(
    () => excludeStoreTypes(filterStoresByType(stores, scopedType), excludedTypes),
    [stores, scopedType, excludedTypes],
  )

  const displayData = useMemo(() => {
    const shown = scopedStores.filter((row) => {
      if (!matchesYesNoTriState(activeFilter, row.isActive)) return false
      if (!matchesYesNoTriState(brandFilter, row.isBrand)) return false
      if (!matchesLocationFilter(locationFilter, row)) return false
      if (!sectionMode && typeFilter !== 'all' && (row.storeType || 'global') !== typeFilter) {
        return false
      }
      if (
        !rowMatchesSearch(
          search,
          row.name,
          row.id,
          row.ownerId,
          row.ownerEmail,
          row.phone,
          row.servicePhone,
          row.address,
          row.description,
          row.startWorkingAt,
          row.endWorkingAt,
          row.preparationTime,
        )
      ) {
        return false
      }
      if (colStoreName && !String(row.name ?? '').toLowerCase().includes(colStoreName.toLowerCase())) {
        return false
      }
      if (colOwnerId && !String(row.ownerId ?? '').toLowerCase().includes(colOwnerId.toLowerCase())) {
        return false
      }
      if (
        colOwnerEmail &&
        !String(row.ownerEmail ?? '').toLowerCase().includes(colOwnerEmail.toLowerCase())
      ) {
        return false
      }
      if (colPhone && !String(row.phone ?? '').toLowerCase().includes(colPhone.toLowerCase())) {
        return false
      }
      if (colAddress && !String(row.address ?? '').toLowerCase().includes(colAddress.toLowerCase())) {
        return false
      }
      if (colDesc && !String(row.description ?? '').toLowerCase().includes(colDesc.toLowerCase())) {
        return false
      }
      if (colActive && colActive.length) {
        const y = colActive.includes('yes')
        const n = colActive.includes('no')
        if (y && !n && !row.isActive) return false
        if (n && !y && row.isActive) return false
      }
      if (colBrand && colBrand.length) {
        const y = colBrand.includes('yes')
        const n = colBrand.includes('no')
        if (y && !n && !row.isBrand) return false
        if (n && !y && row.isBrand) return false
      }
      return true
    })
    return sort ? sortStores(shown, sort) : shown
  }, [
    scopedStores,
    sort,
    sectionMode,
    search,
    activeFilter,
    brandFilter,
    locationFilter,
    typeFilter,
    colStoreName,
    colOwnerId,
    colOwnerEmail,
    colPhone,
    colAddress,
    colDesc,
    colActive,
    colBrand,
  ])

  const displayTotal = displayData.length
  // Products of the stores the filters leave on screen: with the type filter on
  // «متجر سوري» it is every local store's products; on /malls, every market's.
  const displayProductsTotal = useMemo(() => sumProductCounts(displayData), [displayData])

  useEffect(() => {
    setPage(1)
  }, [
    sort,
    search,
    activeFilter,
    brandFilter,
    locationFilter,
    typeFilter,
    colStoreName,
    colOwnerId,
    colOwnerEmail,
    colPhone,
    colAddress,
    colDesc,
    colActive,
    colBrand,
  ])

  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(displayTotal / pageSize) || 1)
    if (page > maxPage) setPage(maxPage)
  }, [displayTotal, pageSize, page])

  const titleSuffix =
    displayTotal !== scopedStores.length
      ? t('shared.shownOfTotal', { shown: displayTotal, total: scopedStores.length })
      : t('shared.count', { count: displayTotal })

  const columns = [
    {
      title: t('stores.list.colLogo'),
      key: 'logo',
      align: 'left',
      width: 72,
      render: (_, row) => (
        <Link
          to={storeProductPaths({ storeType: row.storeType, storeId: row.id }).list}
          title={t('stores.list.openProducts', { name: row.name })}
          aria-label={t('stores.list.openProducts', { name: row.name })}
          className="flex h-10 w-10 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-50 text-slate-400 transition-colors hover:border-[#FF7D29] hover:text-[#FF7D29]"
        >
          {row.logoUrl ? (
            <img
              src={resolvePublicMediaUrl(row.logoUrl)}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <ShopOutlined />
          )}
        </Link>
      ),
    },
    {
      title: t('stores.list.colStore'),
      key: 'name',
      align: 'left',
      filteredValue: colStoreName ? [colStoreName] : null,
      filterDropdown: ({ confirm }) => (
        <ColumnTextFilterDropdown
          placeholder={t('stores.list.filterStore')}
          value={colStoreName}
          onApply={setColStoreName}
          onReset={() => setColStoreName('')}
          confirm={confirm}
        />
      ),
      render: (_, row) => (
        <div>
          <p className="font-medium text-slate-900">{row.name}</p>
          <p className="text-xs text-slate-500">
            #{row.id}
            {sort === 'newest' || sort === 'updated' ? (
              <span
                className="ms-2 whitespace-nowrap"
                title={new Date(sort === 'newest' ? row.createdAt : row.updatedAt).toLocaleString()}
              >
                {t(sort === 'newest' ? 'stores.list.addedAgo' : 'stores.list.updatedAgo', {
                  ago: formatRelativeTime(sort === 'newest' ? row.createdAt : row.updatedAt, t),
                })}
              </span>
            ) : null}
            {needsStoreLocation(row) ? (
              <span
                className="ms-2 rounded border border-amber-200 bg-amber-50 px-1.5 py-px text-[11px] text-amber-700"
                title={t('stores.list.noLocationHint')}
              >
                {t('stores.list.noLocationTag')}
              </span>
            ) : null}
          </p>
        </div>
      ),
    },
    {
      title: t('stores.list.colProducts'),
      dataIndex: 'allProductsCount',
      key: 'allProductsCount',
      align: 'left',
      width: 110,
      sorter: (a, b) => (a.allProductsCount ?? -1) - (b.allProductsCount ?? -1),
      render: (value, row) =>
        value == null ? (
          <span className="text-slate-400">{t('shared.emDash')}</span>
        ) : (
          <Link
            to={storeProductPaths({ storeType: row.storeType, storeId: row.id }).list}
            title={t('stores.list.openProducts', { name: row.name })}
            className="font-medium tabular-nums text-slate-800 hover:text-[#FF7D29]"
          >
            {value.toLocaleString()}
          </Link>
        ),
    },
    {
      title: t('stores.list.colSellerId'),
      dataIndex: 'ownerId',
      key: 'ownerId',
      align: 'left',
      width: 100,
      filteredValue: colOwnerId ? [colOwnerId] : null,
      filterDropdown: ({ confirm }) => (
        <ColumnTextFilterDropdown
          placeholder={t('stores.list.filterSellerId')}
          value={colOwnerId}
          onApply={setColOwnerId}
          onReset={() => setColOwnerId('')}
          confirm={confirm}
        />
      ),
      render: (v) => <SellerLink id={v} name={v} />,
    },
    ...(!sectionMode
      ? [
          {
            title: t('stores.list.colType'),
            dataIndex: 'storeType',
            key: 'storeType',
            align: 'left',
            width: 120,
            render: (value) => (
              <Tag color={STORE_TYPE_TAG_COLORS[value]} style={{ marginInlineEnd: 0 }}>
                {t(`stores.types.${value || 'global'}`)}
              </Tag>
            ),
          },
        ]
      : []),
    {
      title: t('stores.list.colSellerEmail'),
      dataIndex: 'ownerEmail',
      key: 'ownerEmail',
      align: 'left',
      filteredValue: colOwnerEmail ? [colOwnerEmail] : null,
      filterDropdown: ({ confirm }) => (
        <ColumnTextFilterDropdown
          placeholder={t('stores.list.filterEmail')}
          value={colOwnerEmail}
          onApply={setColOwnerEmail}
          onReset={() => setColOwnerEmail('')}
          confirm={confirm}
        />
      ),
      render: (v) => <span className="text-slate-700">{v || t('shared.emDash')}</span>,
    },
    {
      title: t('stores.list.colPhone'),
      dataIndex: 'phone',
      key: 'phone',
      align: 'left',
      filteredValue: colPhone ? [colPhone] : null,
      filterDropdown: ({ confirm }) => (
        <ColumnTextFilterDropdown
          placeholder={t('stores.list.filterPhone')}
          value={colPhone}
          onApply={setColPhone}
          onReset={() => setColPhone('')}
          confirm={confirm}
        />
      ),
      render: (v) => <span className="text-slate-700">{v || t('shared.emDash')}</span>,
    },
    {
      title: t('stores.list.colAddress'),
      dataIndex: 'address',
      key: 'address',
      align: 'left',
      ellipsis: true,
      filteredValue: colAddress ? [colAddress] : null,
      filterDropdown: ({ confirm }) => (
        <ColumnTextFilterDropdown
          placeholder={t('stores.list.filterAddress')}
          value={colAddress}
          onApply={setColAddress}
          onReset={() => setColAddress('')}
          confirm={confirm}
        />
      ),
      render: (v) => <span className="text-slate-600 text-sm">{v || t('shared.emDash')}</span>,
    },
    {
      title: t('stores.list.colDesc'),
      dataIndex: 'description',
      key: 'description',
      align: 'left',
      width: 260,
      filteredValue: colDesc ? [colDesc] : null,
      filterDropdown: ({ confirm }) => (
        <ColumnTextFilterDropdown
          placeholder={t('stores.list.filterDesc')}
          value={colDesc}
          onApply={setColDesc}
          onReset={() => setColDesc('')}
          confirm={confirm}
        />
      ),
      render: (v) => (
        <TruncatedTextCell text={v} emptyLabel={t('shared.emDash')} />
      ),
    },
    ...(section.showsHours
      ? [
          {
            title: t('restaurants.list.colHours'),
            key: 'hours',
            align: 'left',
            width: 150,
            render: (_, row) => (
              <span className="whitespace-nowrap text-sm text-slate-700">
                {row.startWorkingAt && row.endWorkingAt
                  ? `${String(row.startWorkingAt).slice(0, 5)} – ${String(row.endWorkingAt).slice(0, 5)}`
                  : t('restaurants.list.alwaysOpen')}
              </span>
            ),
          },
          ...(section.showsPreparation
            ? [
                {
                  title: t('restaurants.list.colPreparation'),
                  dataIndex: 'preparationTime',
                  key: 'preparationTime',
                  align: 'left',
                  width: 120,
                  render: (value, row) =>
                    formatPreparationRange(value, row.preparationTimeMax, t),
                },
              ]
            : []),
          {
            title: t('restaurants.list.colOpenNow'),
            dataIndex: 'isOpenNow',
            key: 'isOpenNow',
            align: 'left',
            width: 100,
            render: (value) => (
              <Tag color={value ? 'green' : 'red'} style={{ marginInlineEnd: 0 }}>
                {t(value ? 'restaurants.list.open' : 'restaurants.list.closed')}
              </Tag>
            ),
          },
        ]
      : []),
    {
      title: t('stores.list.colActive'),
      dataIndex: 'isActive',
      key: 'isActive',
      align: 'left',
      width: 100,
      filteredValue: colActive && colActive.length ? colActive : null,
      filterDropdown: ({ confirm }) => (
        <TriStateColumnFilter
          options={[
            { value: 'yes', label: t('shared.yes') },
            { value: 'no', label: t('shared.no') },
          ]}
          value={colActive}
          onApply={setColActive}
          confirm={confirm}
        />
      ),
      render: (_, row) => <StoreActiveSwitch row={row} mutation={setStoreActiveMutation} />,
    },
    {
      title: t('stores.list.colBrand'),
      dataIndex: 'isBrand',
      key: 'isBrand',
      align: 'left',
      width: 90,
      filteredValue: colBrand && colBrand.length ? colBrand : null,
      filterDropdown: ({ confirm }) => (
        <TriStateColumnFilter
          options={[
            { value: 'yes', label: t('shared.yes') },
            { value: 'no', label: t('shared.no') },
          ]}
          value={colBrand}
          onApply={setColBrand}
          confirm={confirm}
        />
      ),
      // The brand flag and deleting a store are the admin's.
      render: (_, row) =>
        isAdmin ? (
          <StoreBrandSwitch row={row} mutation={setStoreBrandMutation} />
        ) : (
          <span className="text-sm text-slate-600">{t(row.isBrand ? 'shared.yes' : 'shared.no')}</span>
        ),
    },
    // Rows arrive in the customer app's order (GET /api/stores/ ranks them for an
    // admin), so with no sorter picked the table reads top to bottom as the app does.
    ...(isAdmin
      ? [
          {
            title: <span title={t('stores.list.colRankingHint')}>{t('stores.list.colRanking')}</span>,
            key: 'ranking',
            align: 'left',
            width: 170,
            sorter: (a, b) => (a.recentDeliveredOrders ?? -1) - (b.recentDeliveredOrders ?? -1),
            render: (_, row) => (
              <div className="space-y-1 text-xs">
                {row.pinOrder != null ? (
                  <Tag
                    color={row.isPinned ? 'orange' : 'default'}
                    icon={<PushpinFilled />}
                    style={{ marginInlineEnd: 0 }}
                    title={row.isPinned ? undefined : t('stores.list.pinExpired')}
                  >
                    {t('stores.list.pinnedTag', { order: row.pinOrder })}
                    {row.pinnedUntil
                      ? ` · ${row.isPinned ? t('stores.list.pinnedUntil', { date: row.pinnedUntil }) : t('stores.list.pinExpired')}`
                      : ''}
                  </Tag>
                ) : null}
                {row.recentDeliveredOrders != null ? (
                  <p className="tabular-nums text-slate-800">
                    {t('stores.list.recentOrders', { count: row.recentDeliveredOrders })}
                  </p>
                ) : null}
                {row.deliveredOrders != null ? (
                  <p className="tabular-nums text-slate-500">
                    {t('stores.list.allOrders', { count: row.deliveredOrders })}
                  </p>
                ) : null}
              </div>
            ),
          },
        ]
      : []),
    {
      title: t('stores.list.colContract'),
      dataIndex: 'contractPercent',
      key: 'contractPercent',
      align: 'left',
      width: 140,
      sorter: (a, b) => (a.contractPercent ?? 0) - (b.contractPercent ?? 0),
      render: (value, row) =>
        value ? (
          <Tag color={row.feeMode === 'merchant' ? 'blue' : 'gold'} style={{ marginInlineEnd: 0 }}>
            {`${value}% · ${t(`stores.feeMode.${row.feeMode}Short`)}`}
          </Tag>
        ) : (
          <span className="text-sm text-slate-400">0%</span>
        ),
    },
    {
      title: t('shared.actions'),
      key: 'actions',
      align: 'left',
      width: 140,
      fixed: 'right',
      render: (_, row) => (
        <TableRowActions
          editTo={`${section.path}/${row.id}/edit`}
          showDelete={isAdmin}
          deleteLoading={String(deletingId) === String(row.id)}
          onDelete={async () => {
            setDeletingId(row.id)
            try {
              await deleteStore(row.id)
              message.success(t(`${section.i18n}.list.deleted`))
            } catch (err) {
              message.error(
                err?.message ?? t(`${section.i18n}.list.deleteErr`),
              )
            } finally {
              setDeletingId(null)
            }
          }}
          deleteTitle={t(`${section.i18n}.list.deleteTitle`)}
          deleteDescription={t(`${section.i18n}.list.deleteDesc`)}
        />
      ),
    },
  ]

  return (
    <div className="space-y-6">
      {error ? (
        <Alert
          type="error"
          title={t(`${section.i18n}.list.loadError`)}
          description={error}
          showIcon
          action={
            <Button type="button" variant="ghost" onClick={() => fetchStores()}>
              {t('shared.retry')}
            </Button>
          }
        />
      ) : null}

      <Card
        title={t(
          sectionMode
            ? `${section.i18n}.list.title`
            : mallMode
              ? 'malls.list.title'
              : 'stores.list.title',
          {
            suffix: titleSuffix,
          },
        )}
        actions={
          <>
            {displayProductsTotal != null ? (
              <span
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600"
                title={t('stores.list.productsTotalHint')}
              >
                {t('stores.list.productsTotal')}:{' '}
                <span className="font-semibold tabular-nums text-slate-900">
                  {displayProductsTotal.toLocaleString()}
                </span>
              </span>
            ) : null}
            {mallMode ? null : (
              <DashboardAddLinkButton to={`${section.path}/create`}>
                {t(section.newKey)}
              </DashboardAddLinkButton>
            )}
          </>
        }
      >
        <Spin spinning={loading}>
          <DashboardTableToolbar
            searchPlaceholder={t(`${section.i18n}.list.searchPlaceholder`)}
            searchValue={search}
            onSearchChange={setSearch}
            filterSlot={
              <>
                {sort ? (
                  <Select
                    value={sort}
                    onChange={setSort}
                    className="min-w-[170px]"
                    aria-label={t('stores.list.sortLabel')}
                    title={t('stores.list.sortLabel')}
                    options={STORE_SORTS.map((value) => ({
                      value,
                      label: `${t('stores.list.sortLabel')}: ${t(`stores.list.sort.${value}`)}`,
                    }))}
                  />
                ) : null}
                <Select
                  value={activeFilter}
                  onChange={setActiveFilter}
                  className="min-w-[130px]"
                  options={[
                    { value: 'all', label: t('stores.list.activeAny') },
                    { value: 'yes', label: t('stores.list.activeYes') },
                    { value: 'no', label: t('stores.list.activeNo') },
                  ]}
                />
                <Select
                  value={brandFilter}
                  onChange={setBrandFilter}
                  className="min-w-[130px]"
                  options={[
                    { value: 'all', label: t('stores.list.brandAny') },
                    { value: 'yes', label: t('stores.list.brandYes') },
                    { value: 'no', label: t('stores.list.brandNo') },
                  ]}
                />
                <Select
                  value={locationFilter}
                  onChange={setLocationFilter}
                  className="min-w-[130px]"
                  title={t('stores.list.noLocationHint')}
                  options={[
                    { value: 'all', label: t('stores.list.locationAny') },
                    { value: 'yes', label: t('stores.list.locationYes') },
                    { value: 'no', label: t('stores.list.locationNo') },
                  ]}
                />
                {!sectionMode && !mallMode ? (
                  <Select
                    value={typeFilter}
                    onChange={setTypeFilter}
                    className="min-w-[150px]"
                    options={[
                      { value: 'all', label: t('stores.list.typeAny') },
                      ...typeFilterOptions.map((value) => ({
                        value,
                        label: t(`stores.types.${value}`),
                      })),
                    ]}
                  />
                ) : null}
              </>
            }
          />
          <Table
            rowKey="id"
            columns={columns}
            dataSource={displayData}
            pagination={buildDashboardPagination({
              page,
              pageSize,
              total: displayTotal,
              showTotal: (total) =>
                t(`${section.i18n}.list.pagination`, { count: total }),
              onChange: (p, ps) => {
                setPage(p)
                setPageSize(ps)
              },
            })}
            {...DASHBOARD_TABLE_PROPS}
          />
        </Spin>
      </Card>
    </div>
  )
}
