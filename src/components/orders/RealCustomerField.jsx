// «الزبون الفعلي» in an order's details (owner, 2026-12-27, Nagham's ask): when the staff order from
// their own account for a customer without internet, they write that customer's name (required)
// and phone (optional) here. Every admin, on the whole cart, until it is delivered; the driver reads
// it at the head of the order's note.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Form, Input, Modal, message } from 'antd'
import { EditOutlined, UserAddOutlined } from '@ant-design/icons'
import { setOrderRealCustomer } from '../../services/orderService.js'
import { refreshOrderQueries } from '../../hooks/useOrderDeliveryStatus.js'
import { NAME_MAX, PHONE_DIGITS_MAX, PHONE_DIGITS_MIN, realCustomerProblem } from '../../utils/realCustomer.js'

/** @param {unknown} err */
function errorText(err) {
  return err && typeof err === 'object' && 'message' in err ? String(err.message) : ''
}

/**
 * @param {{
 *   open: boolean
 *   order: { id: string | number, number?: string }
 *   current: import('../../utils/realCustomer.js').RealCustomer | null
 *   onClose: () => void
 *   afterClose: () => void
 * }} props - Unmount it in `afterClose`: it starts from `current` only when mounted.
 */
function RealCustomerModal({ open, order, current, onClose, afterClose }) {
  const { t } = useTranslation('pages')
  const [name, setName] = useState(current?.name ?? '')
  const [phone, setPhone] = useState(current?.phone ?? '')
  const [tried, setTried] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  // Saving asks for a name: taking it off is the «حذف» button's.
  const problem = realCustomerProblem({ name, phone }) ?? (name.trim() ? null : 'nameRequired')

  /** @param {{ name: string, phone: string }} values @param {string} done */
  const send = async (values, done) => {
    setSubmitting(true)
    try {
      await setOrderRealCustomer(Number(order.id), values)
      message.success(done)
      onClose()
    } catch (err) {
      message.error([t('orders.realCustomer.saveError'), errorText(err)].filter(Boolean).join(' '))
    } finally {
      await refreshOrderQueries()
      setSubmitting(false)
    }
  }

  const save = () => {
    setTried(true)
    if (submitting || problem) return
    void send({ name, phone }, t('orders.realCustomer.saved'))
  }

  const footer = [
    current ? (
      <Button
        key="remove"
        danger
        disabled={submitting}
        onClick={() => void send({ name: '', phone: '' }, t('orders.realCustomer.removed'))}
      >
        {t('orders.realCustomer.remove')}
      </Button>
    ) : null,
    <Button key="cancel" disabled={submitting} onClick={onClose}>
      {t('shared.cancel')}
    </Button>,
    <Button key="save" type="primary" loading={submitting} onClick={save}>
      {t('orders.realCustomer.save')}
    </Button>,
  ]

  return (
    <Modal
      open={open}
      title={t('orders.realCustomer.title', { order: String(order.number ?? order.id) })}
      footer={footer}
      onCancel={() => {
        if (!submitting) onClose()
      }}
      afterClose={afterClose}
      maskClosable={!submitting}
    >
      <div className="space-y-3">
        <Alert type="info" showIcon title={t('orders.realCustomer.hint')} />
        <Form layout="vertical" requiredMark={false} disabled={submitting} onFinish={save}>
          <Form.Item
            label={t('orders.realCustomer.name')}
            validateStatus={tried && (problem === 'nameRequired' || problem === 'nameTooLong') ? 'error' : ''}
            help={
              tried && (problem === 'nameRequired' || problem === 'nameTooLong')
                ? t(`orders.realCustomer.${problem}`, { max: NAME_MAX })
                : undefined
            }
          >
            <Input
              autoFocus
              value={name}
              maxLength={NAME_MAX}
              onChange={(e) => setName(e.target.value)}
              onPressEnter={save}
              placeholder={t('orders.realCustomer.namePlaceholder')}
            />
          </Form.Item>
          <Form.Item
            label={t('orders.realCustomer.phone')}
            className="!mb-0"
            validateStatus={tried && problem === 'phoneInvalid' ? 'error' : ''}
            help={
              tried && problem === 'phoneInvalid'
                ? t('orders.realCustomer.phoneInvalid', { min: PHONE_DIGITS_MIN, max: PHONE_DIGITS_MAX })
                : t('orders.realCustomer.phoneHint')
            }
          >
            <Input
              dir="ltr"
              inputMode="tel"
              value={phone}
              maxLength={24}
              onChange={(e) => setPhone(e.target.value)}
              onPressEnter={save}
              placeholder="09xxxxxxxx"
              className="!w-60"
            />
          </Form.Item>
        </Form>
      </div>
    </Modal>
  )
}

/**
 * The row's content: the customer written, or a button to write one.
 * @param {{
 *   order: {
 *     id: string | number
 *     number?: string
 *     realCustomer: import('../../utils/realCustomer.js').RealCustomer | null
 *     realCustomerEditable: boolean
 *   }
 * }} props
 */
export function RealCustomerField({ order }) {
  const { t } = useTranslation('pages')
  const [modal, setModal] = useState(/** @type {{ open: boolean } | null} */ (null))
  const current = order.realCustomer

  return (
    <div className="flex flex-col items-start gap-1">
      {current ? (
        <>
          <span className="font-medium">{current.name}</span>
          {current.phone ? (
            <span className="select-text tabular-nums" dir="ltr">
              {current.phone}
            </span>
          ) : null}
          <span className="text-xs text-slate-500">{t('orders.realCustomer.driverSees')}</span>
        </>
      ) : (
        <span className="text-xs text-slate-500">{t('orders.realCustomer.none')}</span>
      )}
      {order.realCustomerEditable ? (
        <Button
          size="small"
          icon={current ? <EditOutlined /> : <UserAddOutlined />}
          onClick={() => setModal({ open: true })}
        >
          {t(current ? 'orders.realCustomer.edit' : 'orders.realCustomer.add')}
        </Button>
      ) : null}
      {modal ? (
        <RealCustomerModal
          open={modal.open}
          order={order}
          current={current}
          onClose={() => setModal((m) => (m ? { open: false } : m))}
          afterClose={() => setModal(null)}
        />
      ) : null}
    </div>
  )
}
