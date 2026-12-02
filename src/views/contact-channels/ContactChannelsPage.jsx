// View: «تواصل معنا» numbers in the customer app — /api/contact-channels/admin
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Form, Input, InputNumber, Modal, Radio, Space, Spin, Switch, Table, Tag, message } from 'antd'
import { PhoneOutlined, PlusOutlined, WhatsAppOutlined } from '@ant-design/icons'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { DASHBOARD_TABLE_PROPS } from '../../components/tables/tableDefaults.js'
import { useContactChannelsViewModel } from '../../viewmodels/useContactChannelsViewModel.js'

// Mirrors the backend's check (core/models.py contact_number_validator).
const NUMBER_PATTERN = /^\+?[\d\s\-()]{7,24}$/

const EMPTY_FORM = { kind: 'whatsapp', label_ar: '', label_en: '', number: '', sort_order: 0, is_active: true }

function toPayload(row, overrides = {}) {
  return {
    kind: row.kind,
    label_ar: row.label_ar,
    label_en: row.label_en ?? '',
    number: row.number,
    sort_order: row.sort_order ?? 0,
    is_active: Boolean(row.is_active),
    ...overrides,
  }
}

function KindTag({ kind, t }) {
  return kind === 'whatsapp' ? (
    <Tag color="green" icon={<WhatsAppOutlined />}>{t('contactChannels.kind.whatsapp')}</Tag>
  ) : (
    <Tag color="blue" icon={<PhoneOutlined />}>{t('contactChannels.kind.phone')}</Tag>
  )
}

function ActiveSwitch({ row, mutation, t }) {
  const pending = mutation.isPending && mutation.variables?.id === row.id
  const requested = mutation.variables?.payload?.is_active
  const checked = pending && requested !== undefined ? Boolean(requested) : Boolean(row.is_active)
  return (
    <Switch
      checked={checked}
      loading={pending}
      disabled={pending}
      onChange={async (next) => {
        try {
          await mutation.mutateAsync({ id: row.id, payload: toPayload(row, { is_active: next }) })
        } catch (e) {
          message.error(e?.message ?? t('contactChannels.saveFailed'))
        }
      }}
    />
  )
}

export function ContactChannelsPage() {
  const { t } = useTranslation('pages')
  const { channels, loading, error, refetch, createMutation, updateMutation, deleteMutation } =
    useContactChannelsViewModel()
  const [form] = Form.useForm()
  // null = closed, 'new' = creating, a row = editing that row.
  const [editing, setEditing] = useState(null)

  function openCreate() {
    const nextOrder = channels.reduce((max, r) => Math.max(max, r.sort_order ?? 0), -1) + 1
    form.setFieldsValue({ ...EMPTY_FORM, sort_order: nextOrder })
    setEditing('new')
  }

  function openEdit(row) {
    form.setFieldsValue(toPayload(row))
    setEditing(row)
  }

  async function submit() {
    let values
    try {
      values = await form.validateFields()
    } catch {
      return
    }
    const payload = toPayload(values)
    try {
      if (editing === 'new') {
        await createMutation.mutateAsync(payload)
      } else {
        await updateMutation.mutateAsync({ id: editing.id, payload })
      }
      message.success(t('contactChannels.saved'))
      setEditing(null)
    } catch (e) {
      message.error(e?.message ?? t('contactChannels.saveFailed'))
    }
  }

  const columns = useMemo(
    () => [
      { title: t('contactChannels.col.order'), dataIndex: 'sort_order', width: 80 },
      {
        title: t('contactChannels.col.label'),
        key: 'label',
        render: (_, row) => (
          <div>
            <div className="font-medium">{row.label_ar}</div>
            {row.label_en ? <div className="text-xs text-slate-500">{row.label_en}</div> : null}
          </div>
        ),
      },
      {
        title: t('contactChannels.col.kind'),
        dataIndex: 'kind',
        render: (kind) => <KindTag kind={kind} t={t} />,
      },
      {
        title: t('contactChannels.col.number'),
        dataIndex: 'number',
        render: (number, row) => (
          <a href={row.link} target="_blank" rel="noreferrer" dir="ltr" className="font-mono">
            {number}
          </a>
        ),
      },
      {
        title: t('contactChannels.col.active'),
        key: 'is_active',
        render: (_, row) => <ActiveSwitch row={row} mutation={updateMutation} t={t} />,
      },
      {
        title: t('shared.actions'),
        key: 'actions',
        render: (_, row) => (
          <Space>
            <Button type="button" variant="secondary" className="text-xs" onClick={() => openEdit(row)}>
              {t('shared.edit')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="text-xs text-red-700 border-red-200 hover:bg-red-50"
              loading={deleteMutation.isPending && deleteMutation.variables === row.id}
              onClick={() =>
                Modal.confirm({
                  title: t('contactChannels.deleteTitle'),
                  content: t('contactChannels.deleteDesc', { label: row.label_ar, number: row.number }),
                  okText: t('shared.delete'),
                  okButtonProps: { danger: true },
                  onOk: async () => {
                    try {
                      await deleteMutation.mutateAsync(row.id)
                      message.success(t('contactChannels.deleted'))
                    } catch (e) {
                      message.error(e?.message ?? t('contactChannels.deleteFailed'))
                    }
                  },
                })
              }
            >
              {t('shared.delete')}
            </Button>
          </Space>
        ),
      },
    ],
    // openEdit only touches the stable form instance and state setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, updateMutation, deleteMutation],
  )

  return (
    <div className="space-y-6">
      {error ? (
        <Alert
          type="error"
          title={t('contactChannels.loadError')}
          description={error}
          showIcon
          action={
            <Button type="button" variant="ghost" onClick={() => refetch()}>
              {t('shared.retry')}
            </Button>
          }
        />
      ) : null}

      <Card
        title={t('contactChannels.title')}
        actions={
          <Button type="button" variant="primary" onClick={openCreate} className="inline-flex min-h-9 items-center gap-1">
            <PlusOutlined />
            {t('contactChannels.add')}
          </Button>
        }
      >
        <p className="text-sm text-slate-600 mb-4 max-w-2xl">{t('contactChannels.intro')}</p>
        <Spin spinning={loading}>
          <Table
            rowKey="id"
            columns={columns}
            dataSource={channels}
            pagination={false}
            locale={{ emptyText: t('contactChannels.empty') }}
            {...DASHBOARD_TABLE_PROPS}
          />
        </Spin>
      </Card>

      <Modal
        title={editing === 'new' ? t('contactChannels.createTitle') : t('contactChannels.editTitle')}
        open={editing != null}
        onCancel={() => setEditing(null)}
        onOk={submit}
        okText={t('shared.save')}
        confirmLoading={createMutation.isPending || updateMutation.isPending}
        forceRender
        width={520}
      >
        <Form form={form} layout="vertical" className="pt-2" initialValues={EMPTY_FORM}>
          <Form.Item name="kind" label={t('contactChannels.field.kind')} rules={[{ required: true }]}>
            <Radio.Group
              optionType="button"
              options={[
                { value: 'whatsapp', label: t('contactChannels.kind.whatsapp') },
                { value: 'phone', label: t('contactChannels.kind.phone') },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="number"
            label={t('contactChannels.field.number')}
            extra={t('contactChannels.field.numberHint')}
            rules={[
              { required: true, whitespace: true, message: t('contactChannels.field.numberRequired') },
              { pattern: NUMBER_PATTERN, message: t('contactChannels.field.numberInvalid') },
            ]}
          >
            <Input dir="ltr" placeholder="0991234567" maxLength={24} />
          </Form.Item>
          <Form.Item
            name="label_ar"
            label={t('contactChannels.field.labelAr')}
            rules={[{ required: true, whitespace: true, message: t('contactChannels.field.labelRequired') }]}
          >
            <Input placeholder={t('contactChannels.field.labelArPlaceholder')} maxLength={60} />
          </Form.Item>
          <Form.Item
            name="label_en"
            label={t('contactChannels.field.labelEn')}
            extra={t('contactChannels.field.labelEnHint')}
          >
            <Input dir="ltr" placeholder="Customer care" maxLength={60} />
          </Form.Item>
          <Space size="large" align="start">
            <Form.Item
              name="sort_order"
              label={t('contactChannels.field.sortOrder')}
              extra={t('contactChannels.field.sortOrderHint')}
            >
              <InputNumber min={0} precision={0} />
            </Form.Item>
            <Form.Item name="is_active" label={t('contactChannels.field.isActive')} valuePropName="checked">
              <Switch />
            </Form.Item>
          </Space>
        </Form>
      </Modal>
    </div>
  )
}
