import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ADD_LINES_MAX,
  ADD_NOTE_MAX,
  ADD_QUANTITY_MAX,
  addProductLine,
  addableParts,
  additionTotal,
  applyPriceChanges,
  buildAddItemsBody,
  canSubmitLines,
  clampQuantity,
  isProductAddable,
  lineMaxQuantity,
  lineProblem,
  lineTotal,
  normalizeAddable,
  parsePricesChanged,
  selectVariant,
} from '../src/utils/orderAddItems.js'
import { normalizeOrderDetail } from '../src/utils/orderDetail.js'

// --- who sees «إضافة صنف» -------------------------------------------------------------

let nextLineId = 9000
const line = (orderId, extra = {}) => ({
  id: (nextLineId += 1),
  order_id: orderId,
  product_id: 5,
  product_name: 'منتج',
  product_price: 1000,
  quantity: 1,
  line_total: 1000,
  ...extra,
})

const cart = (stores, items) =>
  normalizeOrderDetail({ id: stores[0]?.order_id ?? 1, order_type: 'store', store_name: 'متجر', status: 'pending', items, stores })

const part = (orderId, status, extra = {}) => ({
  order_id: orderId,
  order_type: 'store',
  store_name: `متجر ${orderId}`,
  status,
  total: 1000,
  ...extra,
})

test('an admin can add to a store part that is pending, confirmed or preparing', () => {
  for (const status of ['pending', 'confirmed', 'preparing']) {
    const detail = cart([part(11, status)], [line(11)])
    assert.deepEqual(addableParts(detail, { isAdmin: true }), [{ orderId: 11, storeName: 'متجر 11' }])
  }
})

test('no addition once a part is on its way, delivered or cancelled', () => {
  for (const status of ['out_for_delivery', 'delivered', 'cancelled', '']) {
    const detail = cart([part(11, status)], [line(11)])
    assert.deepEqual(addableParts(detail, { isAdmin: true }), [], status)
  }
})

test('admins only', () => {
  const detail = cart([part(11, 'pending')], [line(11)])
  assert.deepEqual(addableParts(detail, { isAdmin: false }), [])
  assert.deepEqual(addableParts(null, { isAdmin: true }), [])
})

test('each part of a split cart is addressed by its own row, not the header id', () => {
  const detail = cart(
    [part(20, 'confirmed'), part(21, 'out_for_delivery'), part(22, 'preparing')],
    [line(20), line(21), line(22)],
  )
  assert.deepEqual(
    addableParts(detail, { isAdmin: true }).map((p) => p.orderId),
    [20, 22],
  )
})

test('a legacy mall row, or a row with no line ids, takes no additions', () => {
  const mall = cart(
    [part(30, 'pending', { order_type: 'mall', moll_name: 'مول' }), part(31, 'pending')],
    [{ product_name: 'سطر مول', product_price: 5, quantity: 1 }, line(31)],
  )
  assert.deepEqual(addableParts(mall, { isAdmin: true }).map((p) => p.orderId), [31])

  const noIds = cart([part(32, 'pending')], [line(32, { id: null })])
  assert.deepEqual(addableParts(noIds, { isAdmin: true }), [])
})

test('an outside-shop order takes no additions', () => {
  const linked = cart(
    [part(40, 'pending')],
    [line(40, { product_id: null, product_external_url: 'https://example.com/item/1' })],
  )
  assert.deepEqual(addableParts(linked, { isAdmin: true }), [])

  const named = cart([part(41, 'pending', { store_name: 'External' })], [line(41)])
  assert.deepEqual(addableParts(named, { isAdmin: true }), [])

  // Only the outside-shop part of a mixed cart is left out.
  const mixed = cart(
    [part(42, 'pending'), part(43, 'pending', { store_name: 'External' })],
    [line(42), line(43, { product_id: null, product_external_url: 'https://example.com/x' })],
  )
  assert.deepEqual(addableParts(mixed, { isAdmin: true }).map((p) => p.orderId), [42])
})

test('an order without parts is its own part, addressed by its lines’ row', () => {
  const detail = normalizeOrderDetail({
    id: 50,
    order_type: 'store',
    store_name: 'متجر',
    status: 'confirmed',
    items: [line(50)],
  })
  assert.deepEqual(addableParts(detail, { isAdmin: true }), [{ orderId: 50, storeName: 'متجر' }])
  assert.deepEqual(addableParts({ ...detail, status: 'delivered' }, { isAdmin: true }), [])
  assert.deepEqual(addableParts({ ...detail, isMock: true }, { isAdmin: true }), [])
})

// --- the addable list ---------------------------------------------------------------------

test('the addable answer is read into numbers; null stock stays untracked', () => {
  const page = normalizeAddable({
    count: 41,
    page: 2,
    page_size: 20,
    results: [
      { product_id: 7, name: ' شاي ', image: null, price: '12500.00', stock: null, has_variants: false, variants: [] },
      {
        product_id: 8,
        name: 'قميص',
        image: 'products/a.jpg',
        price: '30000.00',
        stock: 4,
        has_variants: true,
        variants: [{ variant_id: 81, name: 'أحمر', price: '31000.50', stock: 0 }],
      },
      { name: 'بلا معرّف' },
    ],
  })
  assert.equal(page.count, 41)
  assert.equal(page.page, 2)
  assert.equal(page.pageSize, 20)
  assert.equal(page.results.length, 2)
  assert.deepEqual(page.results[0], {
    productId: 7, name: 'شاي', image: null, price: 12500, stock: null, hasVariants: false, variants: [],
  })
  assert.deepEqual(page.results[1].variants, [{ variantId: 81, name: 'أحمر', price: 31000.5, stock: 0 }])
  assert.deepEqual(normalizeAddable(null), { count: 0, page: 1, pageSize: 20, results: [] })
})

const tea = { productId: 7, name: 'شاي', image: null, price: 12500, stock: null, hasVariants: false, variants: [] }
const shirt = {
  productId: 8,
  name: 'قميص',
  image: null,
  price: 30000,
  stock: null,
  hasVariants: true,
  variants: [
    { variantId: 81, name: 'أحمر', price: 31000.5, stock: 3 },
    { variantId: 82, name: 'أزرق', price: 29000, stock: null },
  ],
}

test('a product with no stock left cannot be added', () => {
  assert.equal(isProductAddable(tea), true)
  assert.equal(isProductAddable({ ...tea, stock: 0 }), false)
  assert.equal(isProductAddable({ ...shirt, variants: [{ ...shirt.variants[0], stock: 0 }] }), false)
  assert.equal(isProductAddable(shirt), true)
})

// --- the chosen lines -----------------------------------------------------------------------

test('adding the same plain product again raises its quantity', () => {
  let lines = addProductLine([], tea, 'a')
  lines = addProductLine(lines, tea, 'b')
  assert.equal(lines.length, 1)
  assert.equal(lines[0].quantity, 2)
  assert.equal(lines[0].key, 'a')
})

test('a product with variants is a new line that waits for its variant', () => {
  let lines = addProductLine([], shirt, 'a')
  lines = addProductLine(lines, shirt, 'b')
  assert.equal(lines.length, 2)
  assert.equal(lines[0].variantId, null)
  assert.equal(lineProblem(lines[0]), 'variant')
  assert.equal(canSubmitLines(lines), false)

  const chosen = selectVariant(lines[0], 81)
  assert.equal(chosen.variantId, 81)
  assert.equal(chosen.price, 31000.5)
  assert.equal(chosen.stock, 3)
  assert.equal(lineProblem(chosen), null)
})

test('no more than 50 lines', () => {
  let lines = []
  for (let i = 0; i < ADD_LINES_MAX + 3; i += 1) lines = addProductLine(lines, shirt, `k${i}`)
  assert.equal(lines.length, ADD_LINES_MAX)
})

test('quantity is at least 1 and at most the stock when it is tracked, else 999', () => {
  const [plain] = addProductLine([], tea, 'a')
  assert.equal(lineMaxQuantity(plain), ADD_QUANTITY_MAX)
  assert.equal(clampQuantity(0, plain), 1)
  assert.equal(clampQuantity(-4, plain), 1)
  assert.equal(clampQuantity('abc', plain), 1)
  assert.equal(clampQuantity(2.7, plain), 2)
  assert.equal(clampQuantity(5000, plain), ADD_QUANTITY_MAX)

  const stocked = { ...plain, stock: 4 }
  assert.equal(lineMaxQuantity(stocked), 4)
  assert.equal(clampQuantity(9, stocked), 4)
  assert.equal(lineProblem({ ...stocked, quantity: 5 }), 'quantity')
  assert.equal(lineProblem({ ...stocked, stock: 0 }), 'stock')

  // Choosing a variant with less stock brings the quantity down to it.
  const [line] = addProductLine([], shirt, 'a')
  assert.equal(selectVariant({ ...line, quantity: 10 }, 81).quantity, 3)
})

test('line totals and the sum of the addition, to the piastre', () => {
  assert.equal(lineTotal({ price: 12500, quantity: 3 }), 37500)
  assert.equal(lineTotal({ price: 0.1, quantity: 3 }), 0.3)
  assert.equal(
    additionTotal([
      { price: 31000.5, quantity: 2 },
      { price: 0.1, quantity: 1 },
      { price: 0.2, quantity: 1 },
    ]),
    62001.3,
  )
  assert.equal(additionTotal([]), 0)
})

test('the request body sends the shown price as expected_price', () => {
  let lines = addProductLine([], tea, 'a')
  lines = addProductLine(lines, shirt, 'b')
  lines = [
    { ...lines[0], quantity: 2, note: '  بدون سكر ' },
    { ...selectVariant(lines[1], 82), note: '   ' },
  ]
  assert.deepEqual(buildAddItemsBody(lines), {
    items: [
      { product_id: 7, variant_id: null, quantity: 2, note: 'بدون سكر', expected_price: 12500 },
      { product_id: 8, variant_id: 82, quantity: 1, note: null, expected_price: 29000 },
    ],
  })
  const long = buildAddItemsBody([{ ...lines[0], note: 'ن'.repeat(ADD_NOTE_MAX + 20) }])
  assert.equal(long.items[0].note.length, ADD_NOTE_MAX)
})

// --- a price rose -----------------------------------------------------------------------------

const pricesChangedBody = {
  detail: 'تغيّرت أسعار بعض المنتجات في سلتك. راجع الأسعار الجديدة ثم أكّد الطلب.',
  code: 'PRICES_CHANGED',
  items: [
    { product_id: 7, variant_id: null, name: 'شاي', expected_price: 12500.0, price: 13000.0 },
    { product_id: 8, variant_id: 82, name: 'قميص', expected_price: 29000.0, price: 29500.25 },
  ],
}

test('the checkout price-change answer is read from the ApiError or an axios error', () => {
  const fromApiError = parsePricesChanged({ status: 409, message: pricesChangedBody.detail, data: pricesChangedBody })
  assert.equal(fromApiError.detail, pricesChangedBody.detail)
  assert.deepEqual(fromApiError.items, [
    { productId: 7, variantId: null, name: 'شاي', expectedPrice: 12500, price: 13000 },
    { productId: 8, variantId: 82, name: 'قميص', expectedPrice: 29000, price: 29500.25 },
  ])
  const fromAxios = parsePricesChanged({ response: { status: 409, data: pricesChangedBody } })
  assert.deepEqual(fromAxios, fromApiError)
})

test('any other error is not a price change', () => {
  assert.equal(parsePricesChanged({ status: 400, data: { detail: 'لا يمكن الإضافة إلى طلب قيد التوصيل' } }), null)
  assert.equal(parsePricesChanged({ status: 409, data: { detail: 'x', code: 'COUPON_TIER_CHANGED' } }), null)
  assert.equal(parsePricesChanged(new Error('Network Error')), null)
  assert.equal(parsePricesChanged(null), null)
})

test('the new prices replace the shown ones and are what the next confirmation sends', () => {
  let lines = addProductLine([], tea, 'a')
  lines = addProductLine(lines, shirt, 'b')
  lines = addProductLine(lines, shirt, 'c')
  lines = [lines[0], selectVariant(lines[1], 82), selectVariant(lines[2], 81)]

  const updated = applyPriceChanges(lines, parsePricesChanged({ data: pricesChangedBody }).items)
  assert.equal(updated[0].price, 13000)
  assert.equal(updated[0].previousPrice, 12500)
  assert.equal(updated[1].price, 29500.25)
  assert.equal(updated[1].previousPrice, 29000)
  assert.equal(updated[1].variants.find((v) => v.variantId === 82).price, 29500.25)
  // The red shirt did not change.
  assert.equal(updated[2], lines[2])

  assert.deepEqual(
    buildAddItemsBody(updated).items.map((item) => item.expected_price),
    [13000, 29500.25, 31000.5],
  )
})
