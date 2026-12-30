import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Form, Input, InputNumber, Select } from 'antd'
import * as categoryService from '../../services/categoryService.js'
import * as productService from '../../services/productService.js'
import { storesListQuery } from '../../query/fetchers/storesList.js'
import { queryKeys } from '../../query/queryKeys.js'
import {
  NO_TARGET,
  RECORD_TARGETS,
  categoryTargetOptions,
  isHttpsUrl,
  notificationTargets,
} from '../../utils/notificationTarget.js'

const SEARCH_DELAY_MS = 300
const PRODUCTS_SHOWN = 20

/** Search by name in rows already loaded. */
function matchesLabel(input, option) {
  return String(option?.label ?? '').toLowerCase().includes(String(input).trim().toLowerCase())
}

function useProductOptions(enabled, search) {
  const [term, setTerm] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [search])
  const params = { page: 1, page_size: PRODUCTS_SHOWN, is_active: true, ...(term ? { q: term } : {}) }
  const query = useQuery({
    queryKey: queryKeys.products.list(params),
    queryFn: ({ signal }) => productService.getProducts(params, { signal }),
    enabled,
  })
  const rows = Array.isArray(query.data) ? query.data : (query.data?.items ?? [])
  return {
    query,
    options: rows.map((row) => ({
      value: String(row.id),
      label: [row.name, row.store_name, `#${row.id}`].filter(Boolean).join(' · '),
    })),
  }
}

/** The product, store or category to open. `value` is antd's `{ value, label }`. */
function RecordPicker({ kind, ...field }) {
  const { t } = useTranslation('pages')
  const [search, setSearch] = useState('')
  const products = useProductOptions(kind === 'product', search)
  const storesQuery = useQuery({ ...storesListQuery(), enabled: kind === 'store' })
  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories.shown(),
    queryFn: ({ signal }) => categoryService.listCategories({ signal, shownOnly: true }),
    enabled: kind === 'category',
  })

  const localOptions = useMemo(() => {
    if (kind === 'store') {
      return (storesQuery.data ?? [])
        .filter((store) => store.isActive)
        .map((store) => ({ value: store.id, label: `${store.name} · #${store.id}` }))
    }
    if (kind === 'category') {
      return categoryTargetOptions(categoriesQuery.data ?? [], (scope) => t(`categories.scopes.${scope}`))
    }
    return []
  }, [kind, storesQuery.data, categoriesQuery.data, t])

  const onServer = kind === 'product'
  const query = onServer ? products.query : kind === 'store' ? storesQuery : categoriesQuery

  return (
    <Select
      {...field}
      labelInValue
      allowClear
      showSearch={
        onServer
          ? { filterOption: false, onSearch: setSearch }
          : { filterOption: matchesLabel }
      }
      loading={query.isFetching}
      status={query.isError ? 'error' : undefined}
      placeholder={t(`notifications.target.pick.${kind}`)}
      notFoundContent={t(
        query.isError
          ? 'notifications.target.loadError'
          : query.isFetching
            ? 'notifications.target.loading'
            : 'notifications.target.notFound',
      )}
      options={onServer ? products.options : localOptions}
    />
  )
}

/**
 * «عند الضغط يفتح», inside a notification form. `withNotificationTarget` turns its fields into the
 * notification's data.
 *
 * @param {{ withOrder?: boolean }} props
 */
export function NotificationTargetFields({ withOrder = false }) {
  const { t } = useTranslation('pages')
  const form = Form.useFormInstance()
  const target = Form.useWatch('target', form) ?? NO_TARGET

  return (
    <>
      <Form.Item
        name="target"
        label={t('notifications.target.label')}
        extra={t('notifications.target.extra')}
        initialValue={NO_TARGET}
      >
        <Select
          className="w-full max-w-md"
          showSearch={{ filterOption: matchesLabel }}
          listHeight={400}
          // A product's number must not stay behind for a store.
          onChange={() => form.setFieldValue('targetRecord', undefined)}
          options={notificationTargets({ withOrder }).map((value) => ({
            value,
            label: t(`notifications.target.options.${value}`),
          }))}
        />
      </Form.Item>
      {RECORD_TARGETS.includes(target) ? (
        <Form.Item
          key={target}
          name="targetRecord"
          label={t(`notifications.target.options.${target}`)}
          rules={[{ required: true, message: t(`notifications.target.pick.${target}`) }]}
        >
          <RecordPicker kind={target} />
        </Form.Item>
      ) : null}
      {target === 'order' ? (
        <Form.Item
          name="targetOrderId"
          label={t('notifications.target.orderId')}
          extra={t('notifications.target.orderExtra')}
          rules={[{ required: true, message: t('notifications.target.orderRequired') }]}
        >
          <InputNumber min={1} precision={0} controls={false} className="w-full max-w-md" />
        </Form.Item>
      ) : null}
      {target === 'link' ? (
        <>
          <Form.Item
            name="targetUrl"
            label={t('notifications.target.url')}
            rules={[
              {
                required: true,
                validator: async (_, value) => {
                  if (!isHttpsUrl(value)) throw new Error(t('notifications.target.urlInvalid'))
                },
              },
            ]}
          >
            <Input dir="ltr" placeholder="https://" />
          </Form.Item>
          <Form.Item name="targetName" label={t('notifications.target.linkName')}>
            <Input maxLength={100} />
          </Form.Item>
        </>
      ) : null}
    </>
  )
}
