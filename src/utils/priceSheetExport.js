/**
 * Runs a price sheet export and, when a counter is given, the store's product count beside it.
 *
 * A store with no products exports a sheet holding only the column names. That file is
 * right (it is the blank template for adding products), but it downloads silently and reads
 * as a broken export, so the caller warns when `empty` is true.
 *
 * `empty` is true only when the count came back as 0. A failed count leaves the export
 * unflagged: the file is still the right one, and a missing notice costs less than a
 * failed download.
 *
 * @param {() => Promise<{ blob: Blob, filename: string | null }>} exportPrices
 * @param {(() => Promise<number>) | undefined} [countProducts]
 * @returns {Promise<{ blob: Blob, filename: string | null, empty: boolean }>}
 */
export async function exportPriceSheetWithCount(exportPrices, countProducts) {
  const counting = countProducts
    ? Promise.resolve()
        .then(countProducts)
        .then(
          (count) => Number(count),
          () => null,
        )
    : Promise.resolve(null)
  const [result, count] = await Promise.all([exportPrices(), counting])
  return { ...result, empty: count === 0 }
}
