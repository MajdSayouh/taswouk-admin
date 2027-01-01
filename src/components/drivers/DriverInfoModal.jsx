// What the admin writes for a driver (owner, 2027-01-01): the name, the vehicle and where they live.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert, Modal } from 'antd'
import { Input } from '../ui/Input'
import { queryKeys } from '../../query/queryKeys.js'
import { updateDriverInfo } from '../../services/deliveryTrackingService.js'

const FIELDS = [
  ['first_name', 'firstName', 100],
  ['last_name', 'lastName', 100],
  ['vehicle_type', 'vehicle', 50],
  ['vehicle_number', 'vehicleNumber', 20],
  ['residence', 'residence', 255],
]

/**
 * Mounted while open, so it always starts from the driver as shown.
 * @param {{ driver: ReturnType<typeof import('../../utils/driverProfile.js').mapDriverProfile>, onClose: () => void }} props
 */
export function DriverInfoModal({ driver, onClose }) {
  const { t } = useTranslation('pages')
  const queryClient = useQueryClient()
  const [form, setForm] = useState({
    first_name: driver.firstName,
    last_name: driver.lastName,
    vehicle_type: driver.vehicleType,
    vehicle_number: driver.vehicleNumber,
    residence: driver.residence,
  })
  const save = useMutation({
    mutationFn: () => updateDriverInfo(driver.id, form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.drivers.all() })
      onClose()
    },
  })
  const named = Boolean(form.first_name.trim() || form.last_name.trim())

  return (
    <Modal
      open
      title={t('driver.editInfo')}
      okText={t('shared.save')}
      cancelText={t('shared.cancel')}
      okButtonProps={{ disabled: !named, loading: save.isPending }}
      onOk={() => save.mutate()}
      onCancel={onClose}
    >
      {save.error ? <Alert type="error" showIcon title={save.error.message} className="!mb-4" /> : null}
      <div className="grid gap-4 md:grid-cols-2">
        {FIELDS.map(([name, label, maxLength]) => (
          <Input
            key={name}
            label={t(`driver.${label}`)}
            name={name}
            value={form[name]}
            maxLength={maxLength}
            className={name === 'residence' ? 'md:col-span-2' : ''}
            onChange={(e) => setForm((prev) => ({ ...prev, [name]: e.target.value }))}
          />
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">{t('driver.editInfoHint')}</p>
    </Modal>
  )
}
