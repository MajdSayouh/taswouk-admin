import assert from 'node:assert/strict'
import test from 'node:test'
import { mapDeliveryRating, orderDeliveryRatings } from '../src/utils/deliveryRating.js'
import { mapDriverProfile } from '../src/utils/driverProfile.js'
import { normalizeOrderDetail } from '../src/utils/orderDetail.js'

const rated = (rating, comment = null) => ({ can_rate: false, rating, comment })
const unrated = { can_rate: true, rating: null, comment: null }
const part = (orderId, name, delivery_rating) => ({
  order_id: orderId,
  order_type: 'store',
  store_name: name,
  status: 'delivered',
  delivery_rating,
})

test('nothing is shown until the customer rates', () => {
  for (const raw of [null, undefined, unrated, rated(0), rated(6)]) assert.equal(mapDeliveryRating(raw), null)
  assert.deepEqual(mapDeliveryRating(rated(4, ' وصل بسرعة ')), { rating: 4, comment: 'وصل بسرعة' })
  assert.deepEqual(orderDeliveryRatings(null), [])
})

test('a single store order shows its rating without naming the store', () => {
  const detail = normalizeOrderDetail({ id: 1, stores: [part(1, 'متجر الورد', rated(5))] })
  assert.deepEqual(orderDeliveryRatings(detail), [{ key: 'store:1', sellerName: '', rating: 5, comment: '' }])
})

test('a cart shows each rated store by name', () => {
  const detail = normalizeOrderDetail({
    id: 1,
    stores: [part(1, 'الورد', rated(5)), part(2, 'الشام', unrated), part(3, 'حمص', rated(2, 'تأخر'))],
  })
  assert.deepEqual(
    orderDeliveryRatings(detail).map((r) => [r.sellerName, r.rating, r.comment]),
    [['الورد', 5, ''], ['حمص', 2, 'تأخر']],
  )
})

test('a single row carries its own rating', () => {
  const detail = normalizeOrderDetail({ id: 1, delivery_rating: rated(3) })
  assert.equal(orderDeliveryRatings(detail)[0].rating, 3)
})

test("the driver's page reads the average, the count and the latest", () => {
  const empty = mapDriverProfile({})
  assert.deepEqual([empty.ratingAverage, empty.ratingCount, empty.recentRatings], [null, 0, []])
  const driver = mapDriverProfile({
    rating_average: 4.5,
    rating_count: 2,
    recent_ratings: [
      { id: 9, order_id: 7, order_type: 'store', number: 'C-6', rating: 4, comment: 'جيد', created_at: '2026-12-29T10:00:00Z' },
    ],
  })
  assert.deepEqual([driver.ratingAverage, driver.ratingCount], [4.5, 2])
  assert.deepEqual(driver.recentRatings[0], {
    key: '9', id: 7, orderType: 'store', number: 'C-6', ratedAt: '2026-12-29T10:00:00Z', rating: 4, comment: 'جيد',
  })
})
