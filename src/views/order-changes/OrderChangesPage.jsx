// «تغييرات طلبات المتاجر السورية» (owner, 2026-12-03): every change note written on a local
// order, newest first, by the day it was written and the order's store. Read-only here — notes
// are written on the order itself (OrderDetailDrawer). Their amounts are for reference only.
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, DatePicker, Empty, Segmented, Select, Table } from 'antd'
import dayjs from 'dayjs'
import { Card } from '../../components/ui/Card'
import { CustomerLink } from '../../components/customers/CustomerLink.jsx'
import { OrderDetailDrawer } from '../../components/orders/OrderDetailDrawer.jsx'
import { ChangeNoteAmount } from '../../components/orders/OrderChangeNotesPanel.jsx'
import {
  DASHBOARD_TABLE_PROPS,
  DEFAULT_PAGE_SIZE,
  buildDashboardPagination,
} from '../../components/tables/tableDefaults.js'
import { useOrderChangeNotesTable } from '../../viewmodels/useOrderChangeNotesViewModel.js'
import { DATE_PRESETS, presetRange } from '../../utils/orderChangeNotes.js'

export function OrderChangesPage() {
  const { t } = useTranslation('pages')
  const [preset, setPreset] = useState(/** @type {string | null} */ ('last7'))
  const [range, setRange] = useState(() => presetRange('last7'))
  const [storeId, setStoreId] = useState(/** @type {number | null} */ (null))
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [openOrderId, setOpenOrderId] = useState(/** @type {number | null} */ (null))

  const filters = useMemo(
    () => ({ dateFrom: range.dateFrom, dateTo: range.dateTo, storeId, page, perPage: pageSize }),
    [range, storeId, page, pageSize],
  )
  const { rows, count, loading, error, refetch, stores, storesLoading } = useOrderChangeNotesTable(filters)

  function choosePreset(value) {
    setPreset(value)
    setRange(presetRange(value))
    setPage(1)
  }

  function chooseRange(values) {
    setPreset(null)
    setPage(1)
    if (!values || !values[0] || !values[1]) {
      setRange({ dateFrom: null, dateTo: null })
      return
    }
    setRange({ dateFrom: values[0].format('YYYY-MM-DD'), dateTo: values[1].format('YYYY-MM-DD') })
  }

  const columns = [
    {
      title: t('orderChanges.colDate'),
      dataIndex: 'at',
      key: 'at',
      width: 170,
      render: (v) => (v ? new Date(v).toLocaleString() : t('shared.emDash')),
    },
    {
      title: t('orderChanges.colOrder'),
      dataIndex: 'order_id',
      key: 'order_id',
      width: 110,
      render: (id) => (
        <Button type="link" size="small" className="!px-0" onClick={() => setOpenOrderId(Number(id))}>
          <bdi dir="ltr">#{id}</bdi>
        </Button>
      ),
    },
    {
      title: t('orderChanges.colStore'),
      dataIndex: 'store_name',
      key: 'store_name',
      render: (name, row) => (
        <span>
          {name || t('shared.emDash')}
          {row.store_type ? (
            <span className="ms-1 text-xs text-slate-500">
              ({t(`orderChanges.sections.${row.store_type}`, { defaultValue: row.store_type })})
            </span>
          ) : null}
        </span>
      ),
    },
    {
      title: t('orderChanges.colCustomer'),
      dataIndex: 'customer_name',
      key: 'customer_name',
      render: (name, row) => <CustomerLink id={row.customer_id} name={name} />,
    },
    {
      title: t('orderChanges.colText'),
      dataIndex: 'text',
      key: 'text',
      render: (text) => <span className="block max-w-md whitespace-pre-line break-words">{text}</span>,
    },
    {
      title: t('orderChanges.colAmount'),
      dataIndex: 'amount_delta',
      key: 'amount_delta',
      width: 140,
      render: (v) => <ChangeNoteAmount value={v} />,
    },
    {
      title: t('orderChanges.colBy'),
      dataIndex: 'by',
      key: 'by',
      render: (v) => v || t('shared.emDash'),
    },
  ]

  return (
    <div className="space-y-6">
      <Card title={t('orderChanges.pageTitle')}>
        <p className="text-sm text-slate-600 mb-4 max-w-3xl">{t('orderChanges.pageIntro')}</p>
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <Segmented
            value={preset ?? ''}
            onChange={(value) => choosePreset(String(value))}
            options={DATE_PRESETS.map((value) => ({ value, label: t(`orderChanges.presets.${value}`) }))}
          />
          <DatePicker.RangePicker
            value={range.dateFrom && range.dateTo ? [dayjs(range.dateFrom), dayjs(range.dateTo)] : null}
            onChange={chooseRange}
            disabledDate={(d) => d.isAfter(dayjs(), 'day')}
            allowEmpty={[false, false]}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            className="min-w-[220px]"
            placeholder={t('orderChanges.allStores')}
            loading={storesLoading}
            value={storeId ?? undefined}
            onChange={(value) => {
              setStoreId(value ?? null)
              setPage(1)
            }}
            options={stores.map((store) => ({ value: store.id, label: store.name }))}
          />
        </div>
        {error != null ? (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            title={t('orderChanges.loadError')}
            description={error}
            action={
              <Button size="small" onClick={() => refetch()}>
                {t('orderChanges.retry')}
              </Button>
            }
          />
        ) : null}
        <Table
          {...DASHBOARD_TABLE_PROPS}
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={rows}
          locale={{ emptyText: <Empty description={t('orderChanges.tableEmpty')} /> }}
          pagination={buildDashboardPagination({
            page,
            pageSize,
            total: count,
            onChange: (nextPage, nextSize) => {
              setPage(nextSize !== pageSize ? 1 : nextPage)
              setPageSize(nextSize)
            },
            showTotal: (total) => t('orderChanges.total', { count: total }),
          })}
        />
      </Card>

      <OrderDetailDrawer
        open={openOrderId != null}
        orderId={openOrderId != null ? String(openOrderId) : null}
        previewRecord={openOrderId != null ? { orderType: 'store' } : null}
        onClose={() => setOpenOrderId(null)}
      />
    </div>
  )
}
