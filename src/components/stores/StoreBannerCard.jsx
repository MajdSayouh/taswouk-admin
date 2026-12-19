import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert, Modal, Upload, message } from 'antd'
import { DeleteOutlined, PictureOutlined } from '@ant-design/icons'
import * as storeService from '../../services/storeService.js'
import { queryKeys } from '../../query/queryKeys.js'
import { resolvePublicMediaUrl } from '../../utils/mediaUrl.js'
import { Card } from '../ui/Card'
import { Button } from '../ui/Button'

/**
 * The advertising banner inside the store's own page in the customer app (owner, 2026-12-19): one
 * picture, put up here or by the merchant from their app. Unlike the «اللافتات» page, whose banners
 * belong to the whole app. Saves on its own endpoint, apart from the store form.
 *
 * @param {{ storeId: number | string, savedImage: string | null }} props
 *   savedImage — `banner_image` as GET /api/stores/{id} returned it
 */
export function StoreBannerCard({ storeId, savedImage }) {
  const { t } = useTranslation('pages')
  const queryClient = useQueryClient()
  const [file, setFile] = useState(/** @type {File | null} */ (null))
  // What this card saved, standing in for `savedImage` until the page reads the store again.
  const [change, setChange] = useState(
    /** @type {{ from: string | null, to: string | null } | null} */ (null),
  )
  const image = change && change.from === savedImage ? change.to : savedImage

  const preview = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file])
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [preview])

  const bannerMutation = useMutation({
    mutationFn: (picture) =>
      picture
        ? storeService.uploadStoreBanner(storeId, picture)
        : storeService.deleteStoreBanner(storeId),
    onSuccess: (data, picture) => {
      message.success(t(picture ? 'stores.banner.saved' : 'stores.banner.deleted'))
      setChange({ from: savedImage, to: data?.banner_image ?? null })
      setFile(null)
      // Not refetched now: the store form above refills itself from a fresh copy of the store, and
      // would drop whatever the admin typed there and has not saved.
      queryClient.invalidateQueries({
        queryKey: queryKeys.stores.detail(storeId),
        refetchType: 'none',
      })
    },
  })
  const busy = bannerMutation.isPending

  const askDelete = () => {
    Modal.confirm({
      title: t('stores.banner.deleteConfirm'),
      content: t('stores.banner.deleteDetails'),
      okText: t('stores.banner.delete'),
      okButtonProps: { danger: true },
      cancelText: t('shared.cancel'),
      onOk: () => bannerMutation.mutate(null),
    })
  }

  const src = preview || (image ? resolvePublicMediaUrl(image) : '')

  return (
    <Card title={t('stores.banner.title')}>
      <p className="max-w-3xl text-sm text-slate-700">{t('stores.banner.hint')}</p>

      <div className="mt-4 max-w-2xl">
        {src ? (
          <img
            src={src}
            alt={t('stores.banner.alt')}
            className={[
              'max-h-72 w-full rounded-lg border object-contain bg-slate-50',
              file ? 'border-dashed border-[#FF7D29]' : 'border-slate-200',
            ].join(' ')}
          />
        ) : (
          <div className="flex h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500">
            <PictureOutlined className="text-2xl text-slate-400" />
            {t('stores.banner.empty')}
          </div>
        )}
        {file ? (
          <p className="mt-2 text-xs font-medium text-[#FF7D29]">{t('stores.banner.unsaved')}</p>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {file ? (
          <>
            <Button type="button" loading={busy} onClick={() => bannerMutation.mutate(file)}>
              {t('stores.banner.save')}
            </Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setFile(null)}>
              {t('shared.cancel')}
            </Button>
          </>
        ) : (
          <>
            <Upload
              accept="image/*"
              showUploadList={false}
              disabled={busy}
              beforeUpload={(next) => {
                bannerMutation.reset()
                setFile(next)
                return false
              }}
            >
              <Button type="button" variant={image ? 'secondary' : 'primary'} disabled={busy}>
                {t(image ? 'stores.banner.change' : 'stores.banner.choose')}
              </Button>
            </Upload>
            {image ? (
              <Button type="button" variant="ghost" loading={busy} onClick={askDelete}>
                <DeleteOutlined className="me-2" />
                {t('stores.banner.delete')}
              </Button>
            ) : null}
          </>
        )}
      </div>
      <p className="mt-2 text-xs text-slate-500">{t('stores.banner.sizeHint')}</p>

      {bannerMutation.isError ? (
        <Alert
          className="mt-3"
          type="error"
          showIcon
          title={bannerMutation.error?.message ?? t('stores.banner.error')}
        />
      ) : null}
    </Card>
  )
}
