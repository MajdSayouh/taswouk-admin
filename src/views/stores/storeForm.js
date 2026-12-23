// The store edit page's form: filled from GET /api/stores/{id}, and sent back by PUT /api/stores/{id}.
import { SYRIAN_GOVERNORATES } from '../../constants/syrianGovernorates.js'
import { normalizeFeeMode } from './contractPercent.js'

export const EMPTY_STORE_FORM = Object.freeze({
  name: '',
  phone: '',
  servicePhone: '',
  address: '',
  description: '',
  currency: 'syp',
  exchangeRate: '',
  useSystemRate: false,
  latitude: '',
  longitude: '',
  storeType: 'global',
  startWorkingAt: '',
  endWorkingAt: '',
  preparationTime: '',
  preparationTimeMax: '',
  minimumOrder: '',
  contactEmail: '',
  priceMatch: false,
  contractPercent: '',
  feeMode: 'customer',
})

const text = (value) => (value == null ? '' : String(value))
const timeInput = (value) => (value ? String(value).slice(0, 5) : '')

function normalizeTime(value) {
  const trimmed = String(value ?? '').trim()
  return trimmed && trimmed.length === 5 ? `${trimmed}:00` : trimmed || null
}

function coordinate(value) {
  const n = value === '' ? NaN : Number(value)
  return Number.isNaN(n) ? null : n
}

/** @param {Record<string, any>} raw @returns {typeof EMPTY_STORE_FORM} */
export function storeFormFromApi(raw) {
  const currency = String(raw.currency ?? 'SYP').toLowerCase() === 'usd' ? 'usd' : 'syp'
  const rate = raw.exchange_rate ?? raw.exchangeRate
  return {
    name: text(raw.name),
    phone: text(raw.phone),
    servicePhone: text(raw.service_phone),
    address: text(raw.address),
    description: text(raw.description),
    currency,
    exchangeRate: text(rate),
    useSystemRate: currency === 'usd' && rate == null,
    latitude: text(raw.latitude),
    longitude: text(raw.longitude),
    storeType: raw.store_type ?? 'global',
    startWorkingAt: timeInput(raw.start_working_at),
    endWorkingAt: timeInput(raw.end_working_at),
    preparationTime: text(raw.preparation_time),
    preparationTimeMax: text(raw.preparation_time_max),
    minimumOrder: text(raw.minimum_order),
    contactEmail: text(raw.contact_email),
    priceMatch: Boolean(raw.price_match),
    contractPercent: text(raw.contract_percent),
    feeMode: normalizeFeeMode(raw.fee_mode),
  }
}

/**
 * Body of the PUT. An emptied text goes out as "", which clears it: null means "not sent" there and
 * kept the old text while the page said it was saved. The currency is not part of it: changing it
 * converts every price of the store (StoreCurrencyModal).
 * @param {typeof EMPTY_STORE_FORM} form
 * @param {{ preparation: { min: number | null, max: number | null }, minimumOrder: number }} parsed
 */
export function storeUpdateFields(form, { preparation, minimumOrder }) {
  const address = form.address.trim()
  return {
    name: form.name.trim(),
    phone: form.phone.trim(),
    // Left out for other types, which keeps what is stored.
    ...(form.storeType === 'restaurant' ? { service_phone: form.servicePhone.trim() } : {}),
    address,
    // The picker is a governorate picker, but on edit the backend only
    // fills an *empty* governorate from `address` -- so changing Homs to
    // Aleppo here moved the address and left the store ordered as Homs.
    // Sent only when it is one of the list: older stores hold a street in
    // `address`, which the backend rightly refuses as a governorate.
    ...(SYRIAN_GOVERNORATES.includes(address) ? { governorate: address } : {}),
    description: form.description.trim(),
    latitude: coordinate(form.latitude),
    longitude: coordinate(form.longitude),
    start_working_at: normalizeTime(form.startWorkingAt),
    end_working_at: normalizeTime(form.endWorkingAt),
    preparation_time: preparation.min,
    preparation_time_max: preparation.max,
    // Only while the type is mall; otherwise left out, which the backend
    // reads as "leave alone" (`None` = not sent for these three).
    ...(form.storeType === 'mall'
      ? {
          minimum_order: minimumOrder,
          // "" clears the address; null would leave the old one.
          contact_email: form.contactEmail.trim(),
          price_match: form.priceMatch,
        }
      : {}),
  }
}
