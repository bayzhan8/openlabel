import type { NormalizedProduct, ScanHistoryEntry, UserPreferences } from '../../types/product'

export const CACHE_TTL_MS = 7 * 86400000

interface CacheRecord {
  product: NormalizedProduct
  expiresAt: number
}

export function createLabelStorage(name = 'openlabel') {
  let connection: Promise<IDBDatabase> | undefined
  const preferencesKey = `${name}:preferences`

  function getMirroredPreferences(): UserPreferences | undefined {
    try {
      const raw = window.localStorage.getItem(preferencesKey)
      const value = raw === null ? undefined : JSON.parse(raw)
      return value && typeof value === 'object' && !Array.isArray(value) ? value : undefined
    } catch {
      return undefined
    }
  }

  function mirrorPreferences(preferences: UserPreferences): boolean {
    try {
      const local = window.localStorage
      try {
        local.setItem(preferencesKey, JSON.stringify(preferences))
        return true
      } catch {
        local.removeItem(preferencesKey)
      }
    } catch {
      return false
    }
    return false
  }

  function open(): Promise<IDBDatabase> {
    if (connection) return connection
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 2)
      request.onupgradeneeded = event => {
        const db = request.result
        if (event.oldVersion < 1) {
          db.createObjectStore('custom', { keyPath: 'barcode' })
          db.createObjectStore('cache')
          db.createObjectStore('preferences')
          db.createObjectStore('history', { keyPath: 'id' })
        }
        db.createObjectStore('saved')
      }
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => {
          db.close()
          connection = undefined
        }
        resolve(db)
      }
      request.onerror = () => reject(request.error)
    }).catch(error => {
      connection = undefined
      throw error
    })
    return connection
  }

  async function transaction<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await open()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode)
      const request = run(tx.objectStore(store))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error ?? request.error)
    })
  }

  return {
    getCustomProduct: (barcode: string): Promise<NormalizedProduct | undefined> =>
      transaction('custom', 'readonly', store => store.get(barcode)),
    async putCustomProduct(product: NormalizedProduct) {
      await transaction('custom', 'readwrite', store => store.put(product))
    },
    async getCachedProduct(barcode: string, now = Date.now()) {
      const record: CacheRecord | undefined = await transaction('cache', 'readonly', store => store.get(barcode))
      return record && { product: record.product, stale: now >= record.expiresAt }
    },
    async putCachedProduct(product: NormalizedProduct, now = Date.now()) {
      const record: CacheRecord = { product, expiresAt: now + CACHE_TTL_MS }
      await transaction('cache', 'readwrite', store => store.put(record, product.barcode))
    },
    getMirroredPreferences,
    async getPreferences(): Promise<UserPreferences> {
      return getMirroredPreferences() ?? (await transaction('preferences', 'readonly', store => store.get('current'))) ?? {}
    },
    async setPreferences(preferences: UserPreferences) {
      const mirrored = mirrorPreferences(preferences)
      try {
        await transaction('preferences', 'readwrite', store => store.put(preferences, 'current'))
      } catch (error) {
        if (!mirrored) throw error
      }
    },
    async getHistory(): Promise<ScanHistoryEntry[]> {
      const entries: ScanHistoryEntry[] = await transaction('history', 'readonly', store => store.getAll())
      return entries.sort((a, b) => b.scannedAt - a.scannedAt)
    },
    async addHistory(entry: ScanHistoryEntry) {
      await transaction('history', 'readwrite', store => store.put(entry))
    },
    async clearHistory() {
      await transaction('history', 'readwrite', store => store.clear())
    },
    async deleteHistory(id: string) {
      await transaction('history', 'readwrite', store => store.delete(id))
    },
    async getSaved(): Promise<string[]> {
      return (await transaction('saved', 'readonly', store => store.getAllKeys())).map(String)
    },
    async setSaved(barcode: string, saved: boolean) {
      if (saved) await transaction('saved', 'readwrite', store => store.put(true, barcode))
      else await transaction('saved', 'readwrite', store => store.delete(barcode))
    },
    async clearCache() {
      await transaction('cache', 'readwrite', store => store.clear())
    },
  }
}

export type LabelStorage = ReturnType<typeof createLabelStorage>
