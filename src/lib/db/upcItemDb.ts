import { normalizeBarcode } from '../barcode'
import type { NormalizedBarcode } from '../barcode'
import { imageUrl, list, record, sourced, text } from './shared'
import type { JsonFetch } from './shared'

export function parseUpcProxyUrl(value: string): URL | undefined {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password && !url.hash &&
      !(url.hostname === 'upcitemdb.com' || url.hostname.endsWith('.upcitemdb.com'))) return url
  } catch { return undefined }
}

export async function lookupUpcItemDb(code: NormalizedBarcode, get: JsonFetch, endpoint: URL) {
  for (const query of code.queries) {
    const url = new URL(endpoint)
    url.searchParams.set('upc', query)
    const result = record(await get(url.href, {
      redirect: 'error',
      isMiss: (status, payload) => (status === 404 && record(payload).code === 'NOT_FOUND') ||
        (status === 400 && record(payload).code === 'INVALID_UPC'),
      validate: value => Array.isArray(record(value).items),
    }))
    for (const raw of list(result.items)) {
      const item = record(raw)
      const matches = [item.upc, item.ean, item.gtin].some(id => {
        const rawCode = text(id)
        return rawCode === query || normalizeBarcode(rawCode ?? '')?.gtin === code.gtin
      })
      if (!matches) continue
      const product = sourced(code.gtin, 'upcitemdb', {
        name: text(item.title), brand: text(item.brand),
        imageUrl: list(item.images).map(imageUrl).find(Boolean), nutriments: {},
      })
      if (product) return product
    }
  }
  return null
}
