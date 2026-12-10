import { normalizeBarcode } from './barcode'

export type CompareBarcodes = [string | null, string | null]
export type UrlRoute = { kind: 'tab' } | { kind: 'product'; barcode: string } | { kind: 'compare'; barcodes: CompareBarcodes }

function valid(value: string | null) {
  const barcode = value?.trim()
  return barcode && normalizeBarcode(barcode) ? barcode : null
}

export function parseUrlState(url: URL): UrlRoute {
  const compare = url.searchParams.get('compare')
  if (compare !== null) {
    const parts = compare.split(',')
    if (parts.length <= 2) {
      const [a, b] = [valid(parts[0]), valid(parts[1] ?? null)]
      if (a || b) return { kind: 'compare', barcodes: [a, b] }
    }
  }
  const barcode = valid(url.searchParams.get('barcode'))
  return barcode ? { kind: 'product', barcode } : { kind: 'tab' }
}

export function buildUrlState(current: URL, route: UrlRoute): string {
  const url = new URL(current)
  url.searchParams.delete('barcode')
  url.searchParams.delete('compare')
  if (route.kind === 'product') url.searchParams.set('barcode', route.barcode)
  if (route.kind === 'compare') {
    const [a, b] = route.barcodes
    url.searchParams.set('compare', [a, b].join(','))
  }
  const query = url.searchParams.toString().replace(/(^|&)compare=([^&]*)/, (_, prefix, value) =>
    `${prefix}compare=${value.replace('%2C', ',')}`)
  return `${url.pathname}${query ? `?${query}` : ''}${url.hash}`
}
