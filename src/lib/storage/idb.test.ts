import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import type { NormalizedProduct } from '../../types/product'
import { createLabelStorage } from './idb'

const product: NormalizedProduct = { barcode: '00036000291452', name: 'Cache item', nutriments: {}, sources: {} }
let n = 0
const storage = () => createLabelStorage(`test-${++n}`)
afterEach(() => vi.restoreAllMocks())

it('keeps cache freshness separate from custom products', async () => {
  const db = storage()
  await db.putCachedProduct(product, 1000)
  expect(await db.getCachedProduct(product.barcode, 1000)).toEqual({ product, stale: false })
  expect(await db.getCachedProduct(product.barcode, 1000 + 7 * 86400000)).toEqual({ product, stale: true })
  expect(await db.getCustomProduct(product.barcode)).toBeUndefined()
  await db.putCustomProduct({ ...product, name: 'My product' })
  expect(await db.getCustomProduct(product.barcode)).toMatchObject({ name: 'My product' })
  expect((await db.getCachedProduct(product.barcode, 1000))?.product).toEqual(product)
})
it('persists preferences and newest-first history across connections', async () => {
  const db = createLabelStorage('persist')
  await db.setPreferences({ weights: { nutrition: 2, additives: 1, organic: 0 } })
  await db.addHistory({ id: 'two', barcode: product.barcode, scannedAt: 2 })
  await db.addHistory({ id: 'one', barcode: product.barcode, scannedAt: 1 })
  const other = createLabelStorage('persist')
  expect(await other.getPreferences()).toEqual({ weights: { nutrition: 2, additives: 1, organic: 0 } })
  expect((await other.getHistory()).map(entry => entry.id)).toEqual(['two', 'one'])
  await other.clearHistory()
  expect(await db.getHistory()).toEqual([])
})
it('has usable empty defaults', async () => {
  const db = storage()
  expect(await db.getCachedProduct(product.barcode)).toBeUndefined()
  expect(await db.getPreferences()).toEqual({})
  expect(await db.getHistory()).toEqual([])
})

it('removes individual history entries, bookmarks, and only the lookup cache', async () => {
  const db = storage()
  await db.putCachedProduct(product)
  await db.putCustomProduct(product)
  await db.addHistory({ id: 'scan', barcode: product.barcode, scannedAt: 1 })
  await db.setSaved(product.barcode, true)
  expect(await db.getSaved()).toEqual([product.barcode])
  await db.setSaved(product.barcode, false)
  await db.deleteHistory('scan')
  await db.clearCache()
  expect(await db.getSaved()).toEqual([])
  expect(await db.getHistory()).toEqual([])
  expect(await db.getCachedProduct(product.barcode)).toBeUndefined()
  expect(await db.getCustomProduct(product.barcode)).toEqual(product)
})
