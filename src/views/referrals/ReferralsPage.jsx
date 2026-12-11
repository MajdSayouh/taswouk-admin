// View: «الدعوات» — referral program settings and every invite.
// GET/PUT /api/referrals/admin/settings, GET /api/referrals/admin/list,
// POST /api/referrals/admin/{id}/cancel, POST /api/referrals/admin/{id}/revoke
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Checkbox, Empty, Form, Input, InputNumber, Modal, Select, Spin, Switch, Table, Tag, message } from 'antd'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { CustomerLink } from '../../components/customers/CustomerLink.jsx'
import { DASHBOARD_TABLE_PROPS } from '../../components/tables/tableDefaults.js'
import { queryKeys } from '../../query/queryKeys.js'
import {
  cancelReferral,
  getReferralSettings,
  getReferrals,
  revokeReferral,
  updateReferralSettings,
} from '../../services/referralService.js'
import { parseInstant } from '../../utils/deliveryTime.js'
import { formatSyp } from '../../utils/externalOrder.js'

const PAGE_SIZE = 50
const STATUSES = ['pending', 'rewarded', 'rejected', 'cancelled']
const STATUS_COLORS = { pending: 'gold', rewarded: 'green', rejected: 'default', cancelled: 'red' }
const when = (value) => parseInstant(value)?.toLocaleString() ?? '—'

function Stat({ label, value }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{value}</div>
    </div>
  )
}

function UserCell({ user }) {
  if (!user) return '—'
  return (
    <div className="flex flex-col">
      <CustomerLink id={user.id} name={user.name} />
      {user.phone ? <bdi className="text-xs tabular-nums text-slate-500">{user.phone}</bdi> : null}
    </div>
  )
}

function SettingsCard() {
  const { t } = useTranslation('pages')
  const queryClient = useQueryClient()
  const [form] = Form.useForm()
  const query = useQuery({
    queryKey: queryKeys.referrals.settings(),
    queryFn: ({ signal }) => getReferralSettings({ signal }),
  })
  const mutation = useMutation({
    mutationFn: updateReferralSettings,
    onSuccess: (data) => queryClient.setQueryData(queryKeys.referrals.settings(), data),
  })

  useEffect(() => {
    if (query.data) form.setFieldsValue(query.data)
  }, [query.data, form])

  async function onFinish(values) {
    try {
      await mutation.mutateAsync(values)
      message.success(t('referrals.saved'))
    } catch (e) {
      message.error(e?.message ?? t('referrals.saveFailed'))
    }
  }

  return (
    <Card title={t('referrals.settingsTitle')}>
      {query.error ? (
        <Alert type="error" showIcon title={t('referrals.loadError')} description={query.error?.message} />
      ) : null}
      <Spin spinning={query.isFetching}>
        <p className="mb-6 max-w-2xl text-sm text-slate-600">{t('referrals.intro')}</p>
        <Form form={form} layout="vertical" className="max-w-md" onFinish={onFinish}>
          <Form.Item name="referral_enabled" label={t('referrals.enabled')} valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item
            name="referral_reward_amount"
            label={t('referrals.rewardAmount')}
            extra={t('referrals.rewardAmountHelp')}
            rules={[{ required: true, type: 'number', min: 0, message: t('referrals.nonNegative') }]}
          >
            <InputNumber className="w-full" min={0} precision={2} addonAfter="SYP" />
          </Form.Item>
          <Form.Item
            name="referral_min_spend"
            label={t('referrals.minSpend')}
            extra={t('referrals.minSpendHelp')}
            rules={[{ required: true, type: 'number', min: 0, message: t('referrals.nonNegative') }]}
          >
            <InputNumber className="w-full" min={0} precision={2} addonAfter="SYP" />
          </Form.Item>
          <Form.Item
            name="referral_claim_days"
            label={t('referrals.claimDays')}
            extra={t('referrals.claimDaysHelp')}
            rules={[{ required: true, type: 'number', min: 0, max: 365, message: t('referrals.claimDaysRange') }]}
          >
            <InputNumber className="w-full" min={0} max={365} precision={0} />
          </Form.Item>
          <p className="text-xs text-slate-500">{t('referrals.newOnlyNote')}</p>
          <Form.Item>
            <Button type="submit" variant="primary" loading={mutation.isPending} disabled={!query.data}>
              {t('shared.save')}
            </Button>
          </Form.Item>
        </Form>
      </Spin>
    </Card>
  )
}

export function ReferralsPage() {
  const { t } = useTranslation('pages')
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('')
  const [searchText, setSearchText] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  // Rewards paid although the friend has not bought the threshold with their
  // own money (the backend's `unearned` filter and `can_revoke`).
  const [unearnedOnly, setUnearnedOnly] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchText.trim())
      setPage(1)
    }, 400)
    return () => clearTimeout(timer)
  }, [searchText])

  const params = { status, search, page, page_size: PAGE_SIZE, unearned: unearnedOnly || undefined }
  const query = useQuery({
    queryKey: queryKeys.referrals.list(params),
    queryFn: ({ signal }) => getReferrals(params, { signal }),
    placeholderData: keepPreviousData,
  })
  const data = query.data
  const summary = data?.summary

  const cancelMutation = useMutation({
    mutationFn: ({ id, note }) => cancelReferral(id, note),
    onSuccess: () => {
      message.success(t('referrals.cancelled'))
      queryClient.invalidateQueries({ queryKey: queryKeys.referrals.all() })
    },
    onError: (e) => message.error(e?.message ?? t('referrals.cancelFailed')),
  })

  const revokeMutation = useMutation({
    mutationFn: ({ id, note }) => revokeReferral(id, note),
    onSuccess: () => {
      message.success(t('referrals.revoked'))
      queryClient.invalidateQueries({ queryKey: queryKeys.referrals.all() })
    },
    onError: (e) => message.error(e?.message ?? t('referrals.revokeFailed')),
  })

  function confirmRevoke(row) {
    let note = ''
    Modal.confirm({
      title: t('referrals.revokeTitle', { id: row.id }),
      content: (
        <div className="space-y-2">
          <p className="text-sm text-slate-600">
            {t('referrals.revokeBody', {
              friend: row.referred?.name ?? '—',
              referrer: row.referrer?.name ?? '—',
              amount: formatSyp(row.reward_amount),
            })}
          </p>
          <Input.TextArea
            rows={2}
            maxLength={500}
            placeholder={t('referrals.revokeNote')}
            onChange={(e) => {
              note = e.target.value
            }}
          />
        </div>
      ),
      okText: t('referrals.revokeOk'),
      okButtonProps: { danger: true },
      cancelText: t('shared.cancel'),
      onOk: () => revokeMutation.mutateAsync({ id: row.id, note }),
    })
  }

  function confirmCancel(row) {
    let note = ''
    Modal.confirm({
      title: t('referrals.cancelTitle'),
      content: (
        <div className="space-y-2">
          <p className="text-sm text-slate-600">{t('referrals.cancelBody')}</p>
          <Input.TextArea
            rows={2}
            maxLength={500}
            placeholder={t('referrals.cancelNote')}
            onChange={(e) => {
              note = e.target.value
            }}
          />
        </div>
      ),
      okText: t('referrals.cancelOk'),
      okButtonProps: { danger: true },
      cancelText: t('shared.cancel'),
      onOk: () => cancelMutation.mutateAsync({ id: row.id, note }),
    })
  }

  const columns = [
    { title: '#', dataIndex: 'id', render: (id) => <span className="tabular-nums">{id}</span> },
    { title: t('referrals.colReferrer'), key: 'referrer', render: (_, row) => <UserCell user={row.referrer} /> },
    { title: t('referrals.colReferred'), key: 'referred', render: (_, row) => <UserCell user={row.referred} /> },
    { title: t('referrals.colCode'), dataIndex: 'code', render: (c) => <bdi className="font-mono">{c}</bdi> },
    {
      title: t('referrals.colStatus'),
      key: 'status',
      render: (_, row) => (
        <div className="flex flex-col gap-1">
          <Tag color={STATUS_COLORS[row.status]} className="!m-0 w-fit">
            {t(`referrals.status.${row.status}`, { defaultValue: row.status_label })}
          </Tag>
          {row.reject_reason ? (
            <span className="text-xs text-slate-500">
              {t(`referrals.reason.${row.reject_reason}`, { defaultValue: row.reject_reason_label })}
            </span>
          ) : null}
          {row.admin_note ? <span className="text-xs text-slate-500">{row.admin_note}</span> : null}
          {row.revoked_at ? (
            <span className="text-xs text-rose-600">
              {t('referrals.revokedInfo', {
                recovered: formatSyp(row.revoked_amount ?? 0),
                shortfall: formatSyp(row.revoke_shortfall ?? 0),
              })}
            </span>
          ) : null}
          {row.revoke_note ? <span className="text-xs text-slate-500">{row.revoke_note}</span> : null}
        </div>
      ),
    },
    {
      title: t('referrals.colReward'),
      dataIndex: 'reward_amount',
      render: (n, row) => (
        <div className="flex flex-col">
          <span className="tabular-nums">{formatSyp(n)}</span>
          {row.min_spend > 0 ? (
            <span className="text-xs text-slate-500">
              {t('referrals.minSpendShort', { amount: formatSyp(row.min_spend) })}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      // What the friend has paid from their own pocket on delivered orders
      // (wallet money excluded) -- the figure the purchase threshold is read on.
      title: t('referrals.colFriendSpend'),
      dataIndex: 'friend_spend',
      render: (n) => <span className="tabular-nums">{formatSyp(n ?? 0)}</span>,
    },
    { title: t('referrals.colJoined'), dataIndex: 'verified_at', render: (v) => <span className="tabular-nums">{when(v)}</span> },
    { title: t('referrals.colRewarded'), dataIndex: 'rewarded_at', render: (v) => <span className="tabular-nums">{when(v)}</span> },
    {
      title: '',
      key: 'actions',
      render: (_, row) =>
        row.can_revoke ? (
          <Button type="button" variant="ghost" className="!text-rose-600" onClick={() => confirmRevoke(row)}>
            {t('referrals.revokeAction')}
          </Button>
        ) : row.status === 'pending' ? (
          <Button type="button" variant="ghost" className="!text-rose-600" onClick={() => confirmCancel(row)}>
            {t('referrals.cancelAction')}
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="space-y-6">
      <SettingsCard />

      <Card title={t('referrals.listTitle')}>
        <div className="space-y-4">
          {query.error ? (
            <Alert
              type="error"
              showIcon
              title={t('referrals.loadError')}
              description={query.error?.message}
              action={
                <Button type="button" variant="ghost" onClick={() => query.refetch()}>
                  {t('shared.retry')}
                </Button>
              }
            />
          ) : null}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <Stat label={t('referrals.statTotal')} value={(summary?.total ?? 0).toLocaleString()} />
            <Stat label={t('referrals.statRewarded')} value={(summary?.rewarded ?? 0).toLocaleString()} />
            <Stat label={t('referrals.statPending')} value={(summary?.pending ?? 0).toLocaleString()} />
            <Stat label={t('referrals.statRejected')} value={(summary?.rejected ?? 0).toLocaleString()} />
            <Stat label={t('referrals.statAmount')} value={formatSyp(summary?.rewarded_amount ?? 0)} />
            <Stat
              label={t('referrals.statUnearned')}
              value={`${(summary?.unearned ?? 0).toLocaleString()} · ${formatSyp(summary?.unearned_amount ?? 0)}`}
            />
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs text-slate-500">
              {t('referrals.colStatus')}
              <Select
                className="w-44"
                allowClear
                placeholder={t('referrals.allStatuses')}
                value={status || undefined}
                onChange={(v) => {
                  setStatus(v ?? '')
                  setPage(1)
                }}
                options={STATUSES.map((s) => ({ value: s, label: t(`referrals.status.${s}`) }))}
              />
            </label>
            <label className="flex grow flex-col gap-1 text-xs text-slate-500 sm:max-w-xs">
              {t('referrals.search')}
              <Input
                allowClear
                value={searchText}
                maxLength={100}
                placeholder={t('referrals.searchPlaceholder')}
                onChange={(e) => setSearchText(e.target.value)}
              />
            </label>
            <Checkbox
              className="pb-1"
              checked={unearnedOnly}
              onChange={(e) => {
                setUnearnedOnly(e.target.checked)
                setPage(1)
              }}
            >
              {t('referrals.unearnedOnly')}
            </Checkbox>
          </div>

          <Table
            rowKey={(row) => String(row.id)}
            loading={query.isFetching}
            columns={columns}
            dataSource={data?.items ?? []}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('referrals.empty')} /> }}
            pagination={{
              current: page,
              pageSize: PAGE_SIZE,
              total: data?.count ?? 0,
              showSizeChanger: false,
              onChange: setPage,
              showTotal: (total) => t('referrals.paginationTotal', { count: total }),
            }}
            {...DASHBOARD_TABLE_PROPS}
          />
        </div>
      </Card>
    </div>
  )
}
