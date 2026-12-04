// View: one merchant of the registry — every field, quick status change, «تسجيل تواصل»,
// documents (download + upload) and the events history.
// GET/PATCH /api/merchants/{id}, POST …/contacts, POST …/documents, GET …/documents/{doc}/file
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import dayjs from 'dayjs'
import {
  Alert,
  DatePicker,
  Descriptions,
  Drawer,
  Empty,
  Form,
  Grid,
  Input,
  Select,
  Spin,
  Tag,
  Timeline,
  Upload,
  message,
} from 'antd'
import { DownloadOutlined, EditOutlined, PaperClipOutlined, UploadOutlined } from '@ant-design/icons'
import { Button } from '../../components/ui/Button'
import { useMerchantDetail, useMerchantMutations } from '../../viewmodels/useMerchantsViewModel.js'
import { checkMerchantUpload, formatFileSize, merchantErrorMessage, toIsoDate } from '../../utils/merchants.js'
import { parseInstant } from '../../utils/deliveryTime.js'
import { MERCHANT_STATUS_COLORS } from './merchantStyles.js'

const DEFAULT_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'gif']
const EVENT_COLORS = { created: 'green', updated: 'gray', status: 'blue', contact: 'orange', document: 'purple' }

const when = (value) => parseInstant(value)?.toLocaleString() ?? '—'

function Section({ title, children }) {
  return (
    <section className="mt-6">
      <h3 className="mb-3 text-sm font-semibold text-slate-800">{title}</h3>
      {children}
    </section>
  )
}

function StatusChange({ merchant, choices }) {
  const { t } = useTranslation('pages')
  const { updateMutation } = useMerchantMutations()
  const [status, setStatus] = useState(merchant.status)
  const [note, setNote] = useState('')

  async function save() {
    try {
      await updateMutation.mutateAsync({ id: merchant.id, payload: { status, status_note: note.trim() } })
      setNote('')
      message.success(t('merchants.detail.statusSaved'))
    } catch (e) {
      message.error(merchantErrorMessage(e, t('merchants.form.saveFailed')))
    }
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <Select className="sm:w-48" value={status} onChange={setStatus} options={choices.options('status')} />
      <Input
        className="grow"
        value={note}
        maxLength={500}
        placeholder={t('merchants.detail.statusNote')}
        onChange={(e) => setNote(e.target.value)}
      />
      <Button
        type="button"
        variant="primary"
        loading={updateMutation.isPending}
        disabled={status === merchant.status}
        onClick={save}
      >
        {t('merchants.detail.saveStatus')}
      </Button>
    </div>
  )
}

function ContactForm({ merchant }) {
  const { t } = useTranslation('pages')
  const [form] = Form.useForm()
  const { contactMutation } = useMerchantMutations()

  async function onFinish(values) {
    try {
      await contactMutation.mutateAsync({
        id: merchant.id,
        payload: { note: values.note.trim(), date: toIsoDate(values.date) },
      })
      form.resetFields()
      message.success(t('merchants.detail.contactSaved'))
    } catch (e) {
      message.error(merchantErrorMessage(e, t('merchants.form.saveFailed')))
    }
  }

  return (
    <Form form={form} layout="vertical" initialValues={{ date: dayjs() }} onFinish={onFinish}>
      <div className="grid gap-x-3 sm:grid-cols-[1fr_12rem]">
        <Form.Item
          name="note"
          label={t('merchants.detail.contactNote')}
          rules={[{ required: true, whitespace: true, message: t('merchants.detail.contactNoteRequired') }]}
        >
          <Input.TextArea rows={2} maxLength={2000} />
        </Form.Item>
        <Form.Item name="date" label={t('merchants.detail.contactDate')}>
          <DatePicker className="w-full" disabledDate={(d) => d.isAfter(dayjs(), 'day')} />
        </Form.Item>
      </div>
      <Button type="submit" variant="secondary" loading={contactMutation.isPending}>
        {t('merchants.detail.contactSave')}
      </Button>
    </Form>
  )
}

function Documents({ merchant, choices }) {
  const { t } = useTranslation('pages')
  const [form] = Form.useForm()
  const [fileList, setFileList] = useState([])
  const { uploadMutation, downloadMutation } = useMerchantMutations()
  const meta = choices.meta
  const extensions = Array.isArray(meta?.allowed_extensions) && meta.allowed_extensions.length
    ? meta.allowed_extensions
    : DEFAULT_EXTENSIONS
  const maxBytes = Number(meta?.max_upload_bytes) || 10 * 1024 * 1024
  const documents = Array.isArray(merchant.documents) ? merchant.documents : []

  function beforeUpload(file) {
    const problem = checkMerchantUpload(file, { max_upload_bytes: maxBytes, allowed_extensions: extensions })
    if (problem === 'too_large') {
      message.error(t('merchants.documents.tooLarge', { size: formatFileSize(maxBytes) }))
    } else if (problem === 'bad_extension') {
      message.error(t('merchants.documents.badExtension', { list: extensions.join(', ') }))
    } else {
      setFileList([file])
    }
    // Held until «رفع»: nothing goes out on pick.
    return Upload.LIST_IGNORE
  }

  async function onFinish(values) {
    const file = fileList[0]
    if (!file) {
      message.error(t('merchants.documents.fileRequired'))
      return
    }
    try {
      await uploadMutation.mutateAsync({
        id: merchant.id,
        payload: { file, kind: values.kind, title: (values.title ?? '').trim() },
      })
      form.resetFields()
      setFileList([])
      message.success(t('merchants.documents.uploaded'))
    } catch (e) {
      message.error(merchantErrorMessage(e, t('merchants.documents.uploadFailed')))
    }
  }

  async function download(doc) {
    try {
      await downloadMutation.mutateAsync({ id: merchant.id, doc })
    } catch (e) {
      message.error(merchantErrorMessage(e, t('merchants.documents.downloadFailed')))
    }
  }

  return (
    <div className="space-y-4">
      {documents.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('merchants.documents.empty')} />
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {documents.map((doc) => (
            <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Tag className="!m-0">{choices.label('document_kind', doc.kind, doc.kind_label)}</Tag>
                  <span className="truncate text-sm font-medium text-slate-900">{doc.title || doc.file_name}</span>
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  <bdi>{doc.file_name}</bdi> · <span className="tabular-nums">{formatFileSize(doc.size)}</span> ·{' '}
                  {doc.uploaded_by || '—'} · <span className="tabular-nums">{when(doc.uploaded_at)}</span>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                loading={downloadMutation.isPending && downloadMutation.variables?.doc?.id === doc.id}
                onClick={() => download(doc)}
              >
                <DownloadOutlined className="me-1" />
                {t('merchants.documents.download')}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Form form={form} layout="vertical" onFinish={onFinish} className="rounded-lg border border-dashed border-slate-300 p-3">
        <div className="grid gap-x-3 sm:grid-cols-2">
          <Form.Item
            name="kind"
            label={t('merchants.documents.kind')}
            rules={[{ required: true, message: t('merchants.documents.kindRequired') }]}
          >
            <Select options={choices.options('document_kind')} />
          </Form.Item>
          <Form.Item name="title" label={t('merchants.documents.title')}>
            <Input maxLength={150} placeholder={t('shared.placeholder')} />
          </Form.Item>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Upload
            accept={extensions.map((e) => `.${e}`).join(',')}
            beforeUpload={beforeUpload}
            showUploadList={false}
            maxCount={1}
          >
            <Button type="button" variant="secondary">
              <PaperClipOutlined className="me-1" />
              {t('merchants.documents.pick')}
            </Button>
          </Upload>
          {fileList[0] ? (
            <span className="text-sm text-slate-700">
              <bdi>{fileList[0].name}</bdi> ({formatFileSize(fileList[0].size)})
            </span>
          ) : (
            <span className="text-xs text-slate-500">
              {t('merchants.documents.limits', { size: formatFileSize(maxBytes), list: extensions.join(', ') })}
            </span>
          )}
          <Button type="submit" variant="primary" loading={uploadMutation.isPending} disabled={!fileList[0]}>
            <UploadOutlined className="me-1" />
            {t('merchants.documents.upload')}
          </Button>
        </div>
      </Form>
    </div>
  )
}

function History({ events, choices }) {
  const { t } = useTranslation('pages')
  if (!events.length) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('merchants.history.empty')} />
  return (
    <Timeline
      items={events.map((ev) => ({
        key: ev.id,
        color: EVENT_COLORS[ev.kind] ?? 'gray',
        content: (
          <div className="text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-slate-900">
                {ev.kind_label || t(`merchants.eventKind.${ev.kind}`, { defaultValue: ev.kind })}
              </span>
              {ev.kind === 'status' && ev.to_status ? (
                <span className="flex items-center gap-1 text-xs">
                  {ev.from_status ? (
                    <>
                      <Tag color={MERCHANT_STATUS_COLORS[ev.from_status]} className="!m-0">
                        {choices.label('status', ev.from_status, ev.from_status_label)}
                      </Tag>
                      <span aria-hidden>←</span>
                    </>
                  ) : null}
                  <Tag color={MERCHANT_STATUS_COLORS[ev.to_status]} className="!m-0">
                    {choices.label('status', ev.to_status, ev.to_status_label)}
                  </Tag>
                </span>
              ) : null}
            </div>
            {ev.note ? <p className="mt-1 whitespace-pre-line text-slate-700">{ev.note}</p> : null}
            <p className="mt-1 text-xs text-slate-500">
              {ev.by || '—'}
              {ev.via ? ` (${t(`merchants.via.${ev.via}`, { defaultValue: ev.via })})` : ''} ·{' '}
              <span className="tabular-nums">{when(ev.at)}</span>
            </p>
          </div>
        ),
      }))}
    />
  )
}

function MerchantDetail({ merchant, choices }) {
  const { t } = useTranslation('pages')
  const f = (name) => t(`merchants.fields.${name}`)
  const text = (v) => (v == null || v === '' ? '—' : v)
  const via = (v) => (v ? t(`merchants.via.${v}`, { defaultValue: v }) : '')
  const phones = [merchant.phone, merchant.phone2].filter(Boolean)

  const items = [
    { key: 'shop_name', label: f('shop_name'), children: text(merchant.shop_name) },
    { key: 'merchant_name', label: f('merchant_name'), children: text(merchant.merchant_name) },
    {
      key: 'phones',
      label: f('phones'),
      children: phones.length ? (
        <span dir="ltr" className="tabular-nums">
          {phones.join(' / ')}
        </span>
      ) : (
        '—'
      ),
    },
    { key: 'city', label: f('city'), children: text(merchant.city) },
    { key: 'area', label: f('area'), children: text(merchant.area) },
    { key: 'address', label: f('address'), children: text(merchant.address) },
    { key: 'store_type', label: f('store_type'), children: choices.label('store_type', merchant.store_type, merchant.store_type_label) },
    { key: 'category', label: f('category'), children: text(merchant.category) },
    { key: 'description', label: f('description'), span: 'filled', children: <span className="whitespace-pre-line">{text(merchant.description)}</span> },
    { key: 'responsible', label: f('responsible'), children: text(merchant.responsible) },
    { key: 'last_contact_date', label: f('last_contact_date'), children: <span className="tabular-nums">{text(merchant.last_contact_date)}</span> },
    { key: 'notes', label: f('notes'), span: 'filled', children: <span className="whitespace-pre-line">{text(merchant.notes)}</span> },
    {
      key: 'commission_percent',
      label: f('commission_percent'),
      children: merchant.commission_percent == null ? '—' : <span className="tabular-nums">{Number(merchant.commission_percent)}%</span>,
    },
    { key: 'payment_method', label: f('payment_method'), children: choices.label('payment_method', merchant.payment_method, merchant.payment_method_label) },
    { key: 'payment_details', label: f('payment_details'), span: 'filled', children: <span className="whitespace-pre-line">{text(merchant.payment_details)}</span> },
    { key: 'commercial_register', label: f('commercial_register'), children: text(merchant.commercial_register) },
    { key: 'taswouk_store_id', label: f('taswouk_store_id'), children: <span className="tabular-nums">{text(merchant.taswouk_store_id)}</span> },
    {
      key: 'created',
      label: f('created_at'),
      children: (
        <span>
          <span className="tabular-nums">{when(merchant.created_at)}</span>
          {merchant.created_by ? ` · ${merchant.created_by}` : ''} {via(merchant.created_via) ? `(${via(merchant.created_via)})` : ''}
        </span>
      ),
    },
    {
      key: 'updated',
      label: f('updated_at'),
      children: (
        <span>
          <span className="tabular-nums">{when(merchant.updated_at)}</span>
          {merchant.updated_by ? ` · ${merchant.updated_by}` : ''} {via(merchant.updated_via) ? `(${via(merchant.updated_via)})` : ''}
        </span>
      ),
    },
  ]

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Tag color={MERCHANT_STATUS_COLORS[merchant.status]} className="!m-0 !text-sm">
          {choices.label('status', merchant.status, merchant.status_label)}
        </Tag>
        {merchant.taswouk_store_id ? (
          <span className="text-xs text-slate-500">{t('merchants.detail.onTaswouk', { id: merchant.taswouk_store_id })}</span>
        ) : null}
      </div>

      <Descriptions size="small" bordered column={{ xs: 1, sm: 1, md: 2 }} items={items} />

      <Section title={t('merchants.detail.statusTitle')}>
        <StatusChange key={merchant.status} merchant={merchant} choices={choices} />
      </Section>

      <Section title={t('merchants.detail.contactTitle')}>
        <ContactForm merchant={merchant} />
      </Section>

      <Section title={t('merchants.documents.sectionTitle', { count: (merchant.documents ?? []).length })}>
        <Documents merchant={merchant} choices={choices} />
      </Section>

      <Section title={t('merchants.history.title')}>
        <History events={Array.isArray(merchant.events) ? merchant.events : []} choices={choices} />
      </Section>
    </div>
  )
}

/**
 * @param {{
 *   merchantId: number | string | null
 *   choices: ReturnType<typeof import('../../viewmodels/useMerchantsViewModel.js').useMerchantMeta>
 *   onClose: () => void
 *   onEdit: (merchant: Record<string, any>) => void
 * }} props
 */
export function MerchantDetailDrawer({ merchantId, choices, onClose, onEdit }) {
  const { t } = useTranslation('pages')
  const screens = Grid.useBreakpoint()
  const { merchant, loading, error, refetch } = useMerchantDetail(merchantId)
  const open = merchantId != null

  return (
    <Drawer
      title={merchant?.shop_name || t('merchants.detail.title')}
      open={open}
      onClose={onClose}
      size={screens.md ? 820 : '100%'}
      destroyOnHidden
      extra={
        merchant ? (
          <Button type="button" variant="secondary" onClick={() => onEdit(merchant)}>
            <EditOutlined className="me-1" />
            {t('shared.edit')}
          </Button>
        ) : null
      }
    >
      {error ? (
        <Alert
          type="error"
          showIcon
          title={t('merchants.detail.loadError')}
          description={merchantErrorMessage(error)}
          action={
            <Button type="button" variant="ghost" onClick={() => refetch()}>
              {t('shared.retry')}
            </Button>
          }
        />
      ) : loading || !merchant ? (
        <div className="flex justify-center py-16">
          <Spin />
        </div>
      ) : (
        <MerchantDetail key={merchant.id} merchant={merchant} choices={choices} />
      )}
    </Drawer>
  )
}
