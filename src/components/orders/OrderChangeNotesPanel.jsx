// «تغييرات الطلب» on a local order (owner, 2026-12-03): what the customer added, cancelled or
// swapped after ordering that was not changed in the system, with an optional ± amount for
// reference only — it changes no total, cost or settlement. Written once, never edited.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Empty, Form, Input, InputNumber, Segmented, Spin, Tag, message } from 'antd'
import { useAddOrderChangeNote, useOrderChangeNotes } from '../../viewmodels/useOrderChangeNotesViewModel.js'
import { NOTE_TEXT_MAX, deltaNumber, formatDelta, signedAmount } from '../../utils/orderChangeNotes.js'

/** @param {{ value: unknown }} props */
export function ChangeNoteAmount({ value }) {
  const n = deltaNumber(value)
  if (n == null) return <span className="text-slate-400">—</span>
  return (
    <Tag color={n > 0 ? 'green' : 'red'} className="!m-0 tabular-nums" dir="ltr">
      {formatDelta(n)}
    </Tag>
  )
}

/** @param {{ orderId: number, storeName?: string, showStoreName?: boolean }} props */
export function OrderChangeNotesPanel({ orderId, storeName = '', showStoreName = false }) {
  const { t } = useTranslation('pages')
  const [form] = Form.useForm()
  const [sign, setSign] = useState(/** @type {'+' | '-'} */ ('+'))
  const notesQuery = useOrderChangeNotes(orderId)
  const addNote = useAddOrderChangeNote(orderId)

  if (notesQuery.isLoading) {
    return <Spin size="small" />
  }
  if (notesQuery.isError) {
    return (
      <Alert
        type="error"
        showIcon
        title={t('orderChanges.loadError')}
        description={notesQuery.error?.message}
        action={
          <Button size="small" onClick={() => notesQuery.refetch()}>
            {t('orderChanges.retry')}
          </Button>
        }
      />
    )
  }
  // The backend decides what is local (no outside-shop line, a local section).
  if (!notesQuery.data?.local) return null

  const notes = notesQuery.data.items

  async function onFinish(values) {
    try {
      await addNote.mutateAsync({
        text: String(values.text ?? '').trim(),
        amount_delta: signedAmount(sign, values.amount),
      })
      message.success(t('orderChanges.saved'))
      form.resetFields()
      setSign('+')
    } catch (err) {
      message.error(err?.message || t('orderChanges.saveError'))
    }
  }

  return (
    <div className="space-y-3">
      {showStoreName && storeName ? (
        <p className="text-xs font-medium text-slate-600">{storeName}</p>
      ) : null}
      {notes.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('orderChanges.empty')} className="!my-2" />
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {notes.map((note) => (
            <li key={note.id} className="flex flex-wrap items-start justify-between gap-2 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="whitespace-pre-line break-words text-sm text-slate-800">{note.text}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {note.by || t('shared.emDash')} · {note.at ? new Date(note.at).toLocaleString() : ''}
                </p>
              </div>
              <ChangeNoteAmount value={note.amount_delta} />
            </li>
          ))}
        </ul>
      )}
      <Form form={form} layout="vertical" onFinish={onFinish} requiredMark={false} className="max-w-xl">
        <Form.Item
          name="text"
          label={t('orderChanges.text')}
          rules={[{ required: true, whitespace: true, message: t('orderChanges.textRequired') }]}
          className="!mb-2"
        >
          <Input.TextArea
            rows={2}
            maxLength={NOTE_TEXT_MAX}
            showCount
            placeholder={t('orderChanges.textPlaceholder')}
          />
        </Form.Item>
        <Form.Item label={t('orderChanges.amount')} extra={t('orderChanges.amountHint')} className="!mb-2">
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              value={sign}
              onChange={(value) => setSign(value === '-' ? '-' : '+')}
              options={[
                { value: '+', label: t('orderChanges.signPlus') },
                { value: '-', label: t('orderChanges.signMinus') },
              ]}
            />
            <Form.Item name="amount" noStyle>
              <InputNumber
                min={0}
                max={999999999999}
                precision={2}
                placeholder={t('orderChanges.amountPlaceholder')}
                addonAfter="SYP"
                className="!w-48"
              />
            </Form.Item>
          </div>
        </Form.Item>
        <Button type="primary" htmlType="submit" loading={addNote.isPending}>
          {t('orderChanges.add')}
        </Button>
      </Form>
    </div>
  )
}
