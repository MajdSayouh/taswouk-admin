// «أوراق الآلية»: the papers a driver uploaded, to open, accept or refuse with a reason.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Empty, Input, Modal, Popconfirm, Select, Skeleton, Tag, Upload, message } from 'antd'
import { Card } from '../ui/Card'
import { Button } from '../ui/Button'
import { queryKeys } from '../../query/queryKeys.js'
import {
  getDriverDocumentFile,
  getDriverDocuments,
  reviewDriverDocument,
  uploadDriverDocument,
} from '../../services/deliveryTrackingService.js'
import { parseInstant } from '../../utils/deliveryTime.js'
import { DOCUMENT_STATUS_COLORS, DOCUMENT_TYPES } from '../../utils/driverDocuments.js'

const REASON_MAX = 300
const FILE_MAX_BYTES = 5 * 1024 * 1024
const FILE_TYPES = '.jpg,.jpeg,.png,.webp,.pdf'
const when = (value) => parseInstant(value)?.toLocaleString() ?? '—'

/** Not a `blob:` address: the live site's Content-Security-Policy refuses pictures from one. */
function dataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

function save(blob, name) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** The admin uploads a paper the driver handed over; it replaces the one of its type. */
function UploadPaper({ driverId }) {
  const { t } = useTranslation('pages')
  const queryClient = useQueryClient()
  const [type, setType] = useState(DOCUMENT_TYPES[0])
  const upload = useMutation({
    mutationFn: (paper) => uploadDriverDocument(driverId, paper),
    onSuccess: () => message.success(t('driver.documents.uploaded')),
    onError: (error) => message.error(error?.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.drivers.all() }),
  })

  function pick(file) {
    if (file.size > FILE_MAX_BYTES) message.error(t('driver.documents.tooBig'))
    else upload.mutate({ type, file })
    return false
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        className="!w-44"
        value={type}
        onChange={setType}
        disabled={upload.isPending}
        aria-label={t('driver.documents.kind')}
        options={DOCUMENT_TYPES.map((value) => ({
          value,
          label: t(`driver.documents.type.${value}`),
        }))}
      />
      <Upload accept={FILE_TYPES} showUploadList={false} beforeUpload={pick} disabled={upload.isPending}>
        <Button type="button" variant="secondary" disabled={upload.isPending}>
          {t(upload.isPending ? 'driver.documents.uploading' : 'driver.documents.upload')}
        </Button>
      </Upload>
    </div>
  )
}

/** @param {{ driverId: number | string, canUpload?: boolean }} props */
export function DriverDocumentsCard({ driverId, canUpload = true }) {
  const { t } = useTranslation('pages')
  const queryClient = useQueryClient()
  const [picture, setPicture] = useState(/** @type {{ url: string, title: string } | null} */ (null))
  const [opening, setOpening] = useState(/** @type {number | null} */ (null))
  const [refusing, setRefusing] = useState(/** @type {any} */ (null))
  const [reason, setReason] = useState('')

  const query = useQuery({
    queryKey: queryKeys.drivers.documents(driverId),
    queryFn: ({ signal }) => getDriverDocuments(driverId, { signal }),
    refetchOnMount: 'always',
  })
  const review = useMutation({
    mutationFn: reviewDriverDocument,
    onSuccess: () => {
      setRefusing(null)
      message.success(t('driver.documents.saved'))
    },
    onError: (error) => message.error(error?.message),
    // Also after a refusal by the server: the driver may have replaced the paper meanwhile.
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.drivers.all() }),
  })
  const documents = query.data ?? []

  async function open(doc) {
    const title = t(`driver.documents.type.${doc.type}`)
    setOpening(doc.id)
    try {
      const blob = await getDriverDocumentFile(doc.id)
      if (blob.type.startsWith('image/')) setPicture({ url: await dataUrl(blob), title })
      else save(blob, `${title}-${doc.id}.pdf`)
    } catch (error) {
      message.error(error?.status === 404 ? t('driver.documents.fileMissing') : t('driver.documents.openError'))
    } finally {
      setOpening(null)
    }
  }

  let body
  if (query.isError && !query.data) {
    body = (
      <Alert
        type="error"
        showIcon
        title={t('driver.documents.loadError')}
        description={query.error?.message}
        action={
          <Button type="button" variant="ghost" onClick={() => query.refetch()}>
            {t('shared.retry')}
          </Button>
        }
      />
    )
  } else if (!query.data) {
    body = <Skeleton active paragraph={{ rows: 2 }} />
  } else if (documents.length === 0) {
    body = <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('driver.documents.empty')} />
  } else {
    body = (
      <ul className="divide-y divide-slate-100">
        {documents.map((doc) => (
          <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                {t(`driver.documents.type.${doc.type}`)}
                <Tag color={DOCUMENT_STATUS_COLORS[doc.status]} className="!m-0">
                  {t(`driver.documents.status.${doc.status}`)}
                </Tag>
              </p>
              <p className="text-xs text-slate-500">
                {t('driver.documents.uploadedAt', { at: when(doc.uploadedAt) })}
                {doc.reviewedAt ? ` · ${t('driver.documents.reviewedAt', { at: when(doc.reviewedAt) })}` : null}
              </p>
              {doc.rejectionReason ? (
                <p className="text-sm text-red-600" dir="auto">
                  {doc.rejectionReason}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={opening === doc.id}
                onClick={() => open(doc)}
              >
                {t('driver.documents.open')}
              </Button>
              {doc.status !== 'approved' ? (
                <Popconfirm
                  title={t('driver.documents.approveConfirm')}
                  okText={t('driver.documents.approve')}
                  cancelText={t('driver.documents.cancel')}
                  onConfirm={() => review.mutate({ id: doc.id, status: 'approved' })}
                >
                  <Button type="button" disabled={review.isPending}>
                    {t('driver.documents.approve')}
                  </Button>
                </Popconfirm>
              ) : null}
              {doc.status !== 'rejected' ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={review.isPending}
                  onClick={() => {
                    setReason('')
                    setRefusing(doc)
                  }}
                >
                  {t('driver.documents.reject')}
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <Card
      title={t('driver.documents.title')}
      actions={canUpload ? <UploadPaper driverId={driverId} /> : null}
    >
      {body}
      <Modal
        open={Boolean(picture)}
        title={picture?.title}
        footer={null}
        width={800}
        onCancel={() => setPicture(null)}
      >
        {picture ? <img src={picture.url} alt={picture.title} className="mx-auto max-h-[75vh] max-w-full" /> : null}
      </Modal>
      <Modal
        open={Boolean(refusing)}
        title={t('driver.documents.rejectTitle')}
        okText={t('driver.documents.reject')}
        cancelText={t('driver.documents.cancel')}
        okButtonProps={{ danger: true, disabled: !reason.trim(), loading: review.isPending }}
        onOk={() =>
          review.mutate({ id: refusing.id, status: 'rejected', reason: reason.trim() })
        }
        onCancel={() => setRefusing(null)}
      >
        <p className="mb-2 text-sm text-slate-600">{t('driver.documents.reasonHint')}</p>
        <Input.TextArea
          autoFocus
          rows={3}
          maxLength={REASON_MAX}
          showCount
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t('driver.documents.reasonPlaceholder')}
        />
      </Modal>
    </Card>
  )
}
