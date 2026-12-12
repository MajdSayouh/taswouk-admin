import assert from 'node:assert/strict'
import test from 'node:test'
import { exportPriceSheetWithCount } from '../src/utils/priceSheetExport.js'

const sheet = { blob: { size: 4800 }, filename: 'store_195_prices.xlsx' }
const exportPrices = async () => sheet

test('a store with no products is flagged empty', async () => {
  const result = await exportPriceSheetWithCount(exportPrices, async () => 0)
  assert.equal(result.empty, true)
  assert.equal(result.blob, sheet.blob)
  assert.equal(result.filename, 'store_195_prices.xlsx')
})

test('a store with products is not flagged', async () => {
  const result = await exportPriceSheetWithCount(exportPrices, async () => 51)
  assert.equal(result.empty, false)
})

test('a failed count still hands back the file, unflagged', async () => {
  const result = await exportPriceSheetWithCount(exportPrices, async () => {
    throw new Error('network')
  })
  assert.equal(result.empty, false)
  assert.equal(result.blob, sheet.blob)
})

test('a counter that throws before returning a promise is treated the same', async () => {
  const result = await exportPriceSheetWithCount(exportPrices, () => {
    throw new Error('sync')
  })
  assert.equal(result.empty, false)
})

test('without a counter nothing is flagged', async () => {
  const result = await exportPriceSheetWithCount(exportPrices)
  assert.equal(result.empty, false)
})

test('a failed export still fails', async () => {
  await assert.rejects(
    exportPriceSheetWithCount(async () => {
      throw new Error('410')
    }, async () => 0),
    /410/,
  )
})
