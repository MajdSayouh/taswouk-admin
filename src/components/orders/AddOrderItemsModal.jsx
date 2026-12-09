// «إضافة صنف» (owner, 2026-12-09): an admin adds lines to one store's part of an order that is
// still pending, confirmed or preparing, so staff stop opening a second order when the customer
// wants something more. Only that store's products; the server notifies the store and customer.
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Alert, Button, Empty, Input, InputNumber, Modal, Select, Table, Tag, message } from 'antd'
import { DeleteOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons'
import { addOrderItems, getAddableOrderItems } from '../../services/orderService.js'
import { queryClient } from '../../query/queryClient.js'
import { queryKeys } from '../../query/queryKeys.js'
import { ProductTableThumbnail } from '../products/ProductTableThumbnail.jsx'
import {
  ADD_LINES_MAX,
  ADD_NOTE_MAX,
  ADDABLE_PAGE_SIZE,
  addProductLine,
  additionTotal,
  applyPriceChanges,
  buildAddItemsBody,
  canSubmitLines,
  clampQuantity,
  isProductAddable,
  lineMaxQuantity,
  lineTotal,
  normalizeAddable,
  parsePricesChanged,
  selectVariant,
} from '../../utils/orderAddItems.js'

/** @param {number} value */
function money(value) {
  return Number(value).toFixed(2)
}

function Thumbnail({ image, productId }) {
  return image ? (
    <ProductTableThumbnail storagePath={image} productId={productId} size={40} />
  ) : (
    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-400">
      —
    </span>
  )
}

/**
 * @param {{
 *   open: boolean
 *   orderId: number | null
 *   storeName?: string
 *   onClose: () => void
 * }} props - `orderId` is the store row the lines go on (`items[].order_id`), as for removal.
 */
export function AddOrderItemsModal({ open, orderId, storeName = '', onClose }) {
  const { t } = useTranslation('pages')
  const [search, setSearch] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)
  const [lines, setLines] = useState(/** @type {import('../../utils/orderAddItems.js').AddLine[]} */ ([]))
  const [priceChange, setPriceChange] = useState(
    /** @type {ReturnType<typeof parsePricesChanged>} */ (null),
  )
  const [submitting, setSubmitting] = useState(false)
  const nextKey = useRef(0)

  // Debounced, and a new term starts again from the first page.
  useEffect(() => {
    const id = setTimeout(() => {
      setSearchQuery(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(id)
  }, [search])

  const params = { search: searchQuery, page, pageSize: ADDABLE_PAGE_SIZE }
  const addableQuery = useQuery({
    queryKey: queryKeys.orders.addable(orderId, params),
    queryFn: async ({ signal }) => normalizeAddable(await getAddableOrderItems(Number(orderId), params, { signal })),
    enabled: open && orderId != null,
    placeholderData: keepPreviousData,
    retry: false,
  })
  const results = addableQuery.data?.results ?? []

  const updateLine = (key, change) =>
    setLines((prev) => prev.map((line) => (line.key === key ? change(line) : line)))

  const handleAdd = (product) => {
    const key = `line-${nextKey.current}`
    nextKey.current += 1
    setLines((prev) => addProductLine(prev, product, key))
  }

  const handleSubmit = async () => {
    if (!canSubmitLines(lines) || submitting || orderId == null) return
    setSubmitting(true)
    try {
      await addOrderItems(Number(orderId), buildAddItemsBody(lines))
      message.success(t('orders.addItems.success', { count: lines.length }))
      onClose()
    } catch (err) {
      const changed = parsePricesChanged(err)
      if (changed) {
        // Nothing was added: show the new prices; the next confirmation sends them.
        setLines((prev) => applyPriceChanges(prev, changed.items))
        setPriceChange(changed)
      } else {
        const detailText = err && typeof err === 'object' && 'message' in err ? String(err.message) : ''
        message.error(detailText ? `${t('orders.addItems.error')} ${detailText}` : t('orders.addItems.error'))
      }
    } finally {
      // As the remove action does: the cart (and this list) are read again either way.
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() })
      setSubmitting(false)
    }
  }

  const resetState = () => {
    setSearch('')
    setSearchQuery('')
    setPage(1)
    setLines([])
    setPriceChange(null)
  }

  const linesFull = lines.length >= ADD_LINES_MAX
  const total = additionTotal(lines)

  const resultColumns = [
    {
      title: '',
      key: 'image',
      width: 56,
      render: (_value, product) => <Thumbnail image={product.image} productId={product.productId} />,
    },
    {
      title: t('orders.detail.colProduct'),
      key: 'name',
      render: (_value, product) => (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span>{product.name || t('shared.emDash')}</span>
          {product.hasVariants ? (
            <Tag className="!m-0">{t('orders.addItems.hasVariants', { count: product.variants.length })}</Tag>
          ) : null}
        </span>
      ),
    },
    {
      title: t('orders.detail.colCustomerPrice'),
      key: 'price',
      width: 150,
      render: (_value, product) => {
        const prices = product.hasVariants && product.variants.length > 0
          ? product.variants.map((variant) => variant.price)
          : [product.price]
        const low = Math.min(...prices)
        const high = Math.max(...prices)
        return (
          <span className="tabular-nums" dir="ltr">
            {low === high ? money(low) : `${money(low)} – ${money(high)}`} SYP
          </span>
        )
      },
    },
    {
      title: t('orders.addItems.colStock'),
      key: 'stock',
      width: 110,
      render: (_value, product) =>
        !isProductAddable(product) ? (
          <Tag color="red" className="!m-0">{t('orders.addItems.outOfStock')}</Tag>
        ) : product.hasVariants ? (
          <span className="text-xs text-slate-500">{t('orders.addItems.stockByVariant')}</span>
        ) : product.stock == null ? (
          <span className="text-xs text-slate-500">{t('orders.addItems.stockUntracked')}</span>
        ) : (
          <span className="tabular-nums">{product.stock}</span>
        ),
    },
    {
      title: '',
      key: 'add',
      width: 96,
      align: 'center',
      render: (_value, product) => (
        <Button
          size="small"
          icon={<PlusOutlined />}
          disabled={!isProductAddable(product) || linesFull || submitting}
          aria-label={t('orders.addItems.addAria', { name: product.name })}
          onClick={() => handleAdd(product)}
        >
          {t('orders.addItems.add')}
        </Button>
      ),
    },
  ]

  const lineColumns = [
    {
      title: t('orders.detail.colProduct'),
      key: 'product',
      render: (_value, line) => {
        const takenVariants = new Set(
          lines
            .filter((other) => other.key !== line.key && other.productId === line.productId && other.variantId != null)
            .map((other) => other.variantId),
        )
        return (
          <div className="flex min-w-[180px] items-start gap-2">
            <Thumbnail image={line.image} productId={line.productId} />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="break-words">{line.name || t('shared.emDash')}</p>
              {line.hasVariants ? (
                <Select
                  size="small"
                  className="w-full min-w-[160px]"
                  value={line.variantId ?? undefined}
                  placeholder={t('orders.addItems.variantPlaceholder')}
                  status={line.variantId == null ? 'error' : undefined}
                  aria-label={t('orders.addItems.variant')}
                  disabled={submitting}
                  options={line.variants.map((variant) => ({
                    value: variant.variantId,
                    disabled: variant.stock === 0 || takenVariants.has(variant.variantId),
                    label: [
                      variant.name || `#${variant.variantId}`,
                      `${money(variant.price)} SYP`,
                      variant.stock === 0 ? t('orders.addItems.outOfStock') : null,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  }))}
                  onChange={(variantId) => updateLine(line.key, (current) => selectVariant(current, variantId))}
                />
              ) : null}
            </div>
          </div>
        )
      },
    },
    {
      title: t('orders.detail.colQty'),
      key: 'quantity',
      width: 104,
      render: (_value, line) => (
        <div>
          <InputNumber
            size="small"
            min={1}
            max={Math.max(1, lineMaxQuantity(line))}
            precision={0}
            value={line.quantity}
            disabled={submitting}
            aria-label={t('orders.detail.colQty')}
            className="!w-20"
            onChange={(value) =>
              updateLine(line.key, (current) => ({ ...current, quantity: clampQuantity(value ?? 1, current) }))
            }
          />
          {line.stock != null ? (
            <p className="mt-0.5 text-xs text-slate-500">{t('orders.addItems.inStock', { count: line.stock })}</p>
          ) : null}
        </div>
      ),
    },
    {
      title: t('orders.addItems.note'),
      key: 'note',
      width: 190,
      render: (_value, line) => (
        <Input
          size="small"
          dir="auto"
          value={line.note}
          maxLength={ADD_NOTE_MAX}
          disabled={submitting}
          placeholder={t('orders.addItems.notePlaceholder')}
          aria-label={t('orders.addItems.note')}
          onChange={(e) => updateLine(line.key, (current) => ({ ...current, note: e.target.value }))}
        />
      ),
    },
    {
      title: t('orders.detail.colPrice'),
      key: 'price',
      width: 110,
      render: (_value, line) => (
        <span className="tabular-nums">
          {line.previousPrice != null && line.previousPrice !== line.price ? (
            <span className="block text-xs text-slate-400 line-through">{money(line.previousPrice)}</span>
          ) : null}
          <span className={line.previousPrice != null && line.previousPrice !== line.price ? 'font-medium text-amber-700' : ''}>
            {money(line.price)}
          </span>
        </span>
      ),
    },
    {
      title: t('orders.detail.colLineTotal'),
      key: 'lineTotal',
      width: 110,
      render: (_value, line) => <span className="tabular-nums font-medium">{money(lineTotal(line))}</span>,
    },
    {
      title: '',
      key: 'remove',
      width: 48,
      align: 'center',
      render: (_value, line) => (
        <Button
          type="text"
          danger
          size="small"
          icon={<DeleteOutlined />}
          disabled={submitting}
          aria-label={t('orders.addItems.removeLineAria', { name: line.name })}
          onClick={() => setLines((prev) => prev.filter((other) => other.key !== line.key))}
        />
      ),
    },
  ]

  return (
    <Modal
      open={open}
      title={storeName ? t('orders.addItems.titleStore', { store: storeName }) : t('orders.addItems.title')}
      width={980}
      okText={priceChange ? t('orders.addItems.confirmNewPrices') : t('orders.addItems.confirm')}
      cancelText={t('shared.cancel')}
      okButtonProps={{ disabled: !canSubmitLines(lines) }}
      confirmLoading={submitting}
      onOk={() => void handleSubmit()}
      onCancel={() => {
        if (!submitting) onClose()
      }}
      afterClose={resetState}
      maskClosable={!submitting}
      styles={{ body: { maxHeight: 'min(74vh, 700px)', overflowY: 'auto' } }}
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600">{t('orders.addItems.hint')}</p>

        <div className="space-y-2">
          <Input
            allowClear
            dir="auto"
            prefix={<SearchOutlined className="text-slate-400" />}
            placeholder={t('orders.addItems.searchPlaceholder')}
            aria-label={t('orders.addItems.searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {addableQuery.isError ? (
            <Alert
              type="error"
              showIcon
              title={t('orders.addItems.loadError')}
              description={addableQuery.error?.message}
              action={
                <Button size="small" onClick={() => addableQuery.refetch()}>
                  {t('shared.retry')}
                </Button>
              }
            />
          ) : (
            <Table
              size="small"
              rowKey="productId"
              loading={addableQuery.isFetching}
              dataSource={results}
              columns={resultColumns}
              locale={{
                emptyText: (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={searchQuery ? t('orders.addItems.noMatches') : t('orders.addItems.noProducts')}
                  />
                ),
              }}
              pagination={{
                current: page,
                pageSize: ADDABLE_PAGE_SIZE,
                total: addableQuery.data?.count ?? 0,
                size: 'small',
                showSizeChanger: false,
                hideOnSinglePage: true,
                onChange: (next) => setPage(next),
              }}
            />
          )}
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-semibold text-slate-800">
            {t('orders.addItems.chosenTitle', { count: lines.length })}
          </h4>
          {priceChange ? (
            <Alert
              type="warning"
              showIcon
              title={priceChange.detail || t('orders.addItems.pricesChanged')}
              description={
                <ul className="space-y-0.5">
                  {priceChange.items.map((item) => (
                    <li key={`${item.productId}:${item.variantId ?? ''}`}>
                      {t('orders.addItems.priceChangeLine', {
                        name: item.name || `#${item.productId}`,
                        from: item.expectedPrice == null ? t('shared.emDash') : money(item.expectedPrice),
                        to: money(item.price),
                      })}
                    </li>
                  ))}
                </ul>
              }
            />
          ) : null}
          {lines.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('orders.addItems.chosenEmpty')} className="!my-2" />
          ) : (
            <>
              <Table size="small" rowKey="key" pagination={false} dataSource={lines} columns={lineColumns} />
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-xs text-slate-500">
                  {linesFull ? t('orders.addItems.linesMax', { max: ADD_LINES_MAX }) : null}
                </span>
                <span>
                  {t('orders.addItems.sum')}:{' '}
                  <span className="font-semibold tabular-nums text-slate-900">{money(total)} SYP</span>
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}
