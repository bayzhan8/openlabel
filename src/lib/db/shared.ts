import type { DatabaseSource, NormalizedProduct, Nutriments, ProductCategory } from '../../types/product'

interface RequestOptions {
  isMiss?: (status: number, payload: unknown) => boolean
  validate?: (payload: unknown) => boolean
  redirect?: RequestRedirect
}
export type FetchFailure = 'network' | 'timeout' | 'invalid_response' | `http_${number}`
export type JsonFetch = (url: string, options?: RequestOptions) => Promise<unknown>
export type Fetcher = typeof fetch

export function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}
export function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}
export function text(value: unknown): string | undefined {
  return typeof value === 'string' ? value.trim() || undefined : undefined
}
export function number(value: unknown): number | undefined {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined
}
export function strings(value: unknown): string[] {
  return list(value).flatMap(item => text(item) ?? [])
}
export function imageUrl(value: unknown): string | undefined {
  const candidate = text(value)
  if (!candidate || !/^https?:\/\//i.test(candidate)) return
  try {
    const url = new URL(candidate)
    if (url.username || url.password) return
    if (url.protocol === 'http:' && !url.port && /^(images|static)\.open(food|products)facts\.org$/.test(url.hostname)) {
      url.protocol = 'https:'
    }
    if (url.protocol === 'https:') return url.href
  } catch { return undefined }
}
export function scale(value: number | undefined, factor: number): number | undefined {
  return value === undefined ? undefined : number((value * factor).toPrecision(15))
}

export function classify(tags: string[]): ProductCategory | undefined {
  const has = (...categories: string[]) => categories.some(category => tags.includes('en:' + category))
  if (has('waters', 'mineral-waters', 'spring-waters', 'drinking-water') && !has('flavored-waters', 'sweetened-beverages')) return 'water'
  if (has('beverages', 'milks', 'plant-based-milks', 'drinkable-yogurts')) return 'beverage'
  if (has('fats', 'oils', 'vegetable-oils', 'nuts', 'seeds', 'oilseed-products', 'olive-oils', 'butters', 'margarines')) return 'fat-oil-nuts-seeds'
  if (has('cheeses')) return 'cheese'
  if (has('beef', 'pork', 'lamb', 'veal', 'red-meat', 'goat-meat', 'venison')) return 'red-meat'
}

export function sourced(gtin: string, source: DatabaseSource, fields: Omit<NormalizedProduct, 'barcode' | 'sources'>): NormalizedProduct | null {
  const sources: NormalizedProduct['sources'] = {}
  for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
    if (key !== 'nutriments' && fields[key] !== undefined) sources[key] = source
  }
  for (const key of Object.keys(fields.nutriments) as (keyof Nutriments)[]) {
    if (fields.nutriments[key] !== undefined) sources[`nutriments.${key}`] = source
  }
  if (!Object.keys(sources).length) return null
  return { ...fields, barcode: gtin, sources }
}

export function makeJsonFetch(fetcher: Fetcher, timeoutMs: number, onFailure?: (reason: FetchFailure) => void): JsonFetch {
  return async (url, options) => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const fail = (reason: FetchFailure) => { if (!controller.signal.aborted) onFailure?.(reason) }
    try {
      return await Promise.race([
        new Promise<undefined>(resolve => {
          timer = setTimeout(() => {
            fail('timeout')
            resolve(undefined)
            controller.abort()
          }, timeoutMs)
        }),
        (async () => {
          const response = await fetcher(url, { signal: controller.signal, redirect: options?.redirect })
          let payload: unknown
          try {
            payload = await response.json()
          } catch {
            // A successful HTTP response can still contain an invalid body.
          }
          if (!response.ok) {
            if (!options?.isMiss?.(response.status, payload)) fail(`http_${response.status}`)
          } else if (payload !== undefined && (!options?.validate || options.validate(payload))) {
            return payload
          } else {
            fail('invalid_response')
          }
        })(),
      ])
    } catch {
      fail('network')
      return undefined
    } finally {
      clearTimeout(timer)
    }
  }
}
