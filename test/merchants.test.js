import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildMerchantListParams,
  checkMerchantUpload,
  choiceLabelMap,
  filenameFromDisposition,
  mapMerchantFieldErrors,
  merchantErrorKind,
  merchantErrorMessage,
  toMerchantPayload,
} from '../src/utils/merchants.js'

test('list params leave out blank filters and clamp the page and page size', () => {
  assert.deepEqual(buildMerchantListParams({ q: '  صيدلية ', status: '', city: undefined, page: 0, page_size: 500 }), {
    q: 'صيدلية',
    page: 1,
    page_size: 100,
  })
  assert.deepEqual(
    buildMerchantListParams({ status: 'joined', store_type: 'pharmacy', responsible: 'سارة', page: 3, page_size: 50 }),
    { status: 'joined', store_type: 'pharmacy', responsible: 'سارة', page: 3, page_size: 50 },
  )
  assert.deepEqual(buildMerchantListParams(), { page: 1, page_size: 25 })
})

test('400 invalid fields split into form field errors and other messages', () => {
  const { fieldErrors, otherMessages } = mapMerchantFieldErrors({
    shop_name: ['هذا الحقل مطلوب.'],
    phone: 'رقم غير صالح',
    __all__: ['خطأ عام'],
    notes: [],
  })
  assert.deepEqual(fieldErrors, [
    { name: 'shop_name', errors: ['هذا الحقل مطلوب.'] },
    { name: 'phone', errors: ['رقم غير صالح'] },
  ])
  assert.deepEqual(otherMessages, ['خطأ عام'])
  assert.deepEqual(mapMerchantFieldErrors(null), { fieldErrors: [], otherMessages: [] })
})

test('error kinds follow the proxy codes', () => {
  assert.equal(merchantErrorKind({ status: 503, data: { code: 'not_configured' } }), 'not_configured')
  assert.equal(merchantErrorKind({ status: 502, data: { code: 'upstream_auth' } }), 'upstream')
  assert.equal(merchantErrorKind({ status: 502 }), 'upstream')
  assert.equal(merchantErrorKind({ status: 409, data: { code: 'duplicate_phone' } }), 'duplicate_phone')
  assert.equal(merchantErrorKind({ status: 400, data: { code: 'invalid' } }), 'invalid')
  assert.equal(merchantErrorKind({ status: 404, data: { code: 'not_found' } }), 'other')
  assert.equal(merchantErrorKind(null), null)
})

test('error message prefers the body error, then detail, then the error message', () => {
  assert.equal(merchantErrorMessage({ message: 'Request failed', data: { error: 'غير موجود' } }), 'غير موجود')
  assert.equal(merchantErrorMessage({ message: 'x', data: { detail: 'تفصيل' } }), 'تفصيل')
  assert.equal(merchantErrorMessage({ message: 'Network down' }), 'Network down')
  assert.equal(merchantErrorMessage({ message: 'Request failed' }, 'تعذّر'), 'تعذّر')
})

test('payload: blanks, dates, commission and store id', () => {
  const day = { format: (f) => (f === 'YYYY-MM-DD' ? '2026-12-01' : '') }
  assert.deepEqual(
    toMerchantPayload({
      shop_name: ' صيدلية الشفاء ',
      phone: undefined,
      last_contact_date: day,
      commission_percent: 12.5,
      taswouk_store_id: '',
      store_type: null,
      unknown: 'x',
    }),
    {
      shop_name: 'صيدلية الشفاء',
      phone: '',
      last_contact_date: '2026-12-01',
      commission_percent: '12.50',
      taswouk_store_id: null,
      store_type: '',
    },
  )
  assert.deepEqual(toMerchantPayload({ commission_percent: null, taswouk_store_id: 15, last_contact_date: null }), {
    commission_percent: null,
    taswouk_store_id: 15,
    last_contact_date: null,
  })
})

test('upload check uses the meta limits', () => {
  const meta = { max_upload_bytes: 1000, allowed_extensions: ['pdf', 'jpg'] }
  assert.equal(checkMerchantUpload({ name: 'a.PDF', size: 10 }, meta), null)
  assert.equal(checkMerchantUpload({ name: 'a.pdf', size: 1001 }, meta), 'too_large')
  assert.equal(checkMerchantUpload({ name: 'a.exe', size: 10 }, meta), 'bad_extension')
  assert.equal(checkMerchantUpload({ name: 'noext', size: 10 }, meta), 'bad_extension')
  assert.equal(checkMerchantUpload({ name: 'big.pdf', size: 11 * 1024 * 1024 }, null), 'too_large')
})

test('labels map and download file name', () => {
  assert.deepEqual(choiceLabelMap([{ value: 'joined', label: 'منضم' }]), { joined: 'منضم' })
  assert.deepEqual(choiceLabelMap(undefined), {})
  assert.equal(
    filenameFromDisposition("attachment; filename*=UTF-8''%D8%B3%D8%AC%D9%84.pdf"),
    'سجل.pdf',
  )
  assert.equal(filenameFromDisposition('attachment; filename="contract.pdf"'), 'contract.pdf')
  assert.equal(filenameFromDisposition(''), null)
})
