import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import type { NormalizedProduct } from '../../types/product'
import { createLabelStorage } from './idb'

const product: NormalizedProduct = { barcode: '00036000291452', name: 'Cache item', nutriments: {}, sources: {} }
let n = 0
const storage = () => createLabelStorage(`test-${++n}`)
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function mirror() {
  const values = new Map<string, string>()
  const localStorage = {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { values.set(key, value) }),
    removeItem: vi.fn((key: string) => values.delete(key)),
  }
  vi.stubGlobal('window', { localStorage })
  return localStorage
}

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

it('restores the latest toggle even when IndexedDB aborts the write', async () => {
  const db = createLabelStorage('interrupted')
  const previous = { showExposureNotes: true, showMacroLens: false }
  await db.setPreferences(previous)
  const local = mirror()
  const put = IDBObjectStore.prototype.put
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(function (this: IDBObjectStore, ...args) {
    const request = put.apply(this, args)
    this.transaction.abort()
    return request
  })

  const next = { ...previous, showExposureNotes: false }
  const saving = db.setPreferences(next)
  expect(local.setItem).toHaveBeenCalledTimes(1)
  expect(await createLabelStorage('interrupted').getPreferences()).toEqual(next)
  await saving

  vi.unstubAllGlobals()
  expect(await createLabelStorage('interrupted').getPreferences()).toEqual(previous)
})

it('falls back to IndexedDB when the mirror is unreadable or cannot be updated', async () => {
  const local = mirror()
  const db = createLabelStorage('fallback')
  await db.setPreferences({ showExposureNotes: true })
  local.getItem.mockReturnValueOnce('invalid JSON')
  expect(await db.getPreferences()).toEqual({ showExposureNotes: true })

  local.setItem.mockImplementationOnce(() => { throw new Error('Storage quota exceeded') })
  await db.setPreferences({ showExposureNotes: false })
  expect(await createLabelStorage('fallback').getPreferences()).toEqual({ showExposureNotes: false })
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
