// View: «تاجر جديد» / «تعديل» drawer of the merchants registry — POST/PATCH /api/merchants/.
// 409 duplicate_phone → confirm and resend with `confirm_duplicate_phone`; 400 invalid → field errors.
import { useTranslation } from 'react-i18next'
import dayjs from 'dayjs'
import { AutoComplete, DatePicker, Drawer, Form, Grid, Input, InputNumber, Modal, Select, Tag, message } from 'antd'
import { Button } from '../../components/ui/Button'
import { useMerchantMutations } from '../../viewmodels/useMerchantsViewModel.js'
import {
  mapMerchantFieldErrors,
  merchantErrorKind,
  merchantErrorMessage,
  toMerchantPayload,
} from '../../utils/merchants.js'
import { MERCHANT_STATUS_COLORS } from './merchantStyles.js'

const EMPTY = {
  merchant_name: '',
  shop_name: '',
  phone: '',
  phone2: '',
  city: '',
  area: '',
  address: '',
  store_type: '',
  category: '',
  description: '',
  status: 'prospect',
  responsible: '',
  last_contact_date: null,
  notes: '',
  commission_percent: null,
  payment_method: '',
  payment_details: '',
  commercial_register: '',
  taswouk_store_id: null,
}

function toFormValues(merchant) {
  if (!merchant) return EMPTY
  const values = {}
  for (const key of Object.keys(EMPTY)) values[key] = merchant[key] ?? EMPTY[key]
  values.last_contact_date = merchant.last_contact_date ? dayjs(merchant.last_contact_date) : null
  values.commission_percent =
    merchant.commission_percent == null || merchant.commission_percent === '' ? null : Number(merchant.commission_percent)
  return values
}

function Group({ title, children }) {
  return (
    <fieldset className="mb-4 rounded-lg border border-slate-200 px-4 pt-2">
      <legend className="px-1 text-sm font-semibold text-slate-800">{title}</legend>
      <div className="grid gap-x-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  )
}

function DuplicateList({ duplicates, label }) {
  return (
    <ul className="mt-2 space-y-2">
      {duplicates.map((d) => (
        <li key={d.id} className="rounded-md border border-slate-200 px-3 py-2 text-sm">
          <div className="font-medium text-slate-900">
            {d.shop_name || '—'}
            {d.merchant_name ? <span className="text-slate-500"> · {d.merchant_name}</span> : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span dir="ltr" className="tabular-nums">
              {[d.phone, d.phone2].filter(Boolean).join(' / ')}
            </span>
            <Tag color={MERCHANT_STATUS_COLORS[d.status]} className="!m-0">
              {label('status', d.status, d.status_label)}
            </Tag>
          </div>
        </li>
      ))}
    </ul>
  )
}

/**
 * @param {{
 *   open: boolean
 *   merchant: Record<string, any> | null   // null → create
 *   choices: ReturnType<typeof import('../../viewmodels/useMerchantsViewModel.js').useMerchantMeta>
 *   onClose: () => void
 *   onSaved: (merchant: Record<string, any>) => void
 * }} props
 */
export function MerchantFormDrawer({ open, merchant, choices, onClose, onSaved }) {
  const { t } = useTranslation('pages')
  const [form] = Form.useForm()
  const screens = Grid.useBreakpoint()
  const { createMutation, updateMutation } = useMerchantMutations()
  const saving = createMutation.isPending || updateMutation.isPending
  const isEdit = Boolean(merchant?.id)

  async function save(payload, confirmDuplicate) {
    const body = confirmDuplicate ? { ...payload, confirm_duplicate_phone: true } : payload
    try {
      const saved = isEdit
        ? await updateMutation.mutateAsync({ id: merchant.id, payload: body })
        : await createMutation.mutateAsync(body)
      message.success(isEdit ? t('merchants.form.updated') : t('merchants.form.created'))
      onSaved(saved)
    } catch (e) {
      const kind = merchantErrorKind(e)
      if (kind === 'duplicate_phone' && !confirmDuplicate) {
        const duplicates = Array.isArray(e?.data?.duplicates) ? e.data.duplicates : []
        Modal.confirm({
          title: t('merchants.duplicate.title'),
          width: 520,
          content: (
            <div>
              <p className="text-sm text-slate-600">{t('merchants.duplicate.body')}</p>
              <DuplicateList duplicates={duplicates} label={choices.label} />
            </div>
          ),
          okText: t('merchants.duplicate.ok'),
          cancelText: t('shared.cancel'),
          onOk: () => save(payload, true),
        })
        return
      }
      if (kind === 'invalid') {
        const { fieldErrors, otherMessages } = mapMerchantFieldErrors(e?.data?.fields)
        form.setFields(fieldErrors)
        if (fieldErrors[0]) form.scrollToField(fieldErrors[0].name)
        message.error(otherMessages[0] || merchantErrorMessage(e, t('merchants.form.saveFailed')))
        return
      }
      message.error(merchantErrorMessage(e, t('merchants.form.saveFailed')))
    }
  }

  function onFinish(values) {
    return save(toMerchantPayload(values), false)
  }

  const f = (name) => t(`merchants.fields.${name}`)
  const optional = { placeholder: t('shared.placeholder') }
  const blankOption = { value: '', label: t('merchants.unset') }

  return (
    <Drawer
      title={isEdit ? t('merchants.form.editTitle', { name: merchant.shop_name }) : t('merchants.form.createTitle')}
      open={open}
      onClose={onClose}
      size={screens.md ? 760 : '100%'}
      destroyOnHidden
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('shared.cancel')}
          </Button>
          <Button type="button" variant="primary" loading={saving} onClick={() => form.submit()}>
            {t('shared.save')}
          </Button>
        </div>
      }
    >
      <Form
        key={merchant?.id ?? 'new'}
        form={form}
        layout="vertical"
        initialValues={toFormValues(merchant)}
        onFinish={onFinish}
        scrollToFirstError
      >
        <Group title={t('merchants.form.groupBasics')}>
          <Form.Item
            name="shop_name"
            label={f('shop_name')}
            rules={[{ required: true, whitespace: true, message: t('merchants.form.shopNameRequired') }]}
          >
            <Input maxLength={150} />
          </Form.Item>
          <Form.Item name="merchant_name" label={f('merchant_name')}>
            <Input maxLength={150} {...optional} />
          </Form.Item>
          <Form.Item name="phone" label={f('phone')}>
            <Input maxLength={30} dir="ltr" inputMode="tel" placeholder="09xxxxxxxx" />
          </Form.Item>
          <Form.Item name="phone2" label={f('phone2')}>
            <Input maxLength={30} dir="ltr" inputMode="tel" {...optional} />
          </Form.Item>
          <Form.Item name="city" label={f('city')}>
            <AutoComplete
              maxLength={80}
              options={choices.cities.map((c) => ({ value: c }))}
              filterOption={(input, option) => String(option?.value ?? '').includes(input)}
              {...optional}
            />
          </Form.Item>
          <Form.Item name="area" label={f('area')}>
            <Input maxLength={120} {...optional} />
          </Form.Item>
          <Form.Item name="address" label={f('address')} className="sm:col-span-2">
            <Input.TextArea rows={2} maxLength={500} {...optional} />
          </Form.Item>
        </Group>

        <Group title={t('merchants.form.groupActivity')}>
          <Form.Item name="store_type" label={f('store_type')}>
            <Select options={[blankOption, ...choices.options('store_type')]} />
          </Form.Item>
          <Form.Item name="category" label={f('category')}>
            <Input maxLength={120} {...optional} />
          </Form.Item>
          <Form.Item name="description" label={f('description')} className="sm:col-span-2">
            <Input.TextArea rows={3} maxLength={2000} showCount {...optional} />
          </Form.Item>
        </Group>

        <Group title={t('merchants.form.groupFollowUp')}>
          <Form.Item name="status" label={f('status')} rules={[{ required: true }]}>
            <Select options={choices.options('status')} />
          </Form.Item>
          <Form.Item name="responsible" label={f('responsible')}>
            <AutoComplete
              maxLength={150}
              options={choices.responsibles.map((r) => ({ value: r }))}
              filterOption={(input, option) => String(option?.value ?? '').includes(input)}
              {...optional}
            />
          </Form.Item>
          <Form.Item name="last_contact_date" label={f('last_contact_date')}>
            <DatePicker className="w-full" disabledDate={(d) => d.isAfter(dayjs(), 'day')} />
          </Form.Item>
          <div />
          <Form.Item name="notes" label={f('notes')} className="sm:col-span-2">
            <Input.TextArea rows={3} maxLength={4000} showCount {...optional} />
          </Form.Item>
        </Group>

        <Group title={t('merchants.form.groupFinance')}>
          <Form.Item
            name="commission_percent"
            label={f('commission_percent')}
            rules={[{ type: 'number', min: 0, max: 100, message: t('merchants.form.commissionRange') }]}
          >
            <InputNumber className="w-full" min={0} max={100} precision={2} step={0.5} suffix="%" />
          </Form.Item>
          <Form.Item name="payment_method" label={f('payment_method')}>
            <Select options={[blankOption, ...choices.options('payment_method')]} />
          </Form.Item>
          <Form.Item name="payment_details" label={f('payment_details')} className="sm:col-span-2">
            <Input.TextArea rows={2} maxLength={1000} {...optional} />
          </Form.Item>
          <Form.Item name="commercial_register" label={f('commercial_register')}>
            <Input maxLength={60} {...optional} />
          </Form.Item>
          <Form.Item
            name="taswouk_store_id"
            label={f('taswouk_store_id')}
            extra={t('merchants.form.storeIdHint')}
            rules={[{ type: 'number', min: 1, message: t('merchants.form.storeIdInvalid') }]}
          >
            <InputNumber className="w-full" min={1} precision={0} {...optional} />
          </Form.Item>
        </Group>
      </Form>
    </Drawer>
  )
}
