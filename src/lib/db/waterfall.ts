import type { DatabaseSource, NormalizedProduct, Nutriments, ScoreGoal, ScoreWeights, UserPreferences } from '../../types/product'
import { normalizeBarcode } from '../barcode'
import type { BarcodeFormat } from '../barcode'
import { calculateNutriScore } from '../scoring/nutriscore'
import { createLabelStorage } from '../storage/idb'
import type { LabelStorage } from '../storage/idb'
import { fetchBetterAlternatives, lookupOpenFoodFacts, searchOpenFoodFacts } from './openFoodFacts'
import { lookupOpenProductsFacts } from './openProductsFacts'
import { makeJsonFetch } from './shared'
import type { Fetcher, FetchFailure, JsonFetch } from './shared'
import { lookupUpcItemDb, parseUpcProxyUrl } from './upcItemDb'
import { lookupUsdaFdc, searchUsdaFdc } from './usdaFdc'

const scalarFields = ['name', 'brand', 'quantity', 'imageUrl', 'category', 'categories', 'packagingMaterials', 'organicVerified', 'organicLabels', 'allergens', 'ingredientsAnalysisTags', 'labelsTags', 'nova', 'novaMarkerGroup'] as const
function mergeField<K extends typeof scalarFields[number]>(target: NormalizedProduct, next: NormalizedProduct, key: K) {
  if (target[key] !== undefined || next[key] === undefined) return
  target[key] = next[key]
  target.sources[key] = next.sources[key]
}

function merge(target: NormalizedProduct, next: NormalizedProduct) {
  for (const key of scalarFields) mergeField(target, next, key)
  if (target.servingQuantityG === undefined && (next.servingQuantityG !== undefined || target.servingSize === undefined)) {
    target.servingSize = next.servingSize
    target.servingQuantityG = next.servingQuantityG
    for (const key of ['servingSize', 'servingQuantityG'] as const) {
      if (next.sources[key]) target.sources[key] = next.sources[key]
      else delete target.sources[key]
    }
  }
  if (!target.ingredientsText && (next.ingredientsText || !target.additivesTags)) {
    for (const key of ['ingredientsText', 'additivesTags'] as const) {
      if (next[key] !== undefined || next.ingredientsText) {
        if (key === 'ingredientsText') target.ingredientsText = next.ingredientsText
        else target.additivesTags = next.additivesTags

        if (next.sources[key]) target.sources[key] = next.sources[key]
        else delete target.sources[key]
      }
    }
  }
  for (const key of Object.keys(next.nutriments) as (keyof Nutriments)[]) {
    if (target.nutriments[key] !== undefined || next.nutriments[key] === undefined) continue
    target.nutriments[key] = next.nutriments[key]
    target.sources[`nutriments.${key}`] = next.sources[`nutriments.${key}`]
  }
  return target
}

function complete(product: NormalizedProduct) {
  return Boolean(product.name && (product.ingredientsText || product.category === 'water') &&
    calculateNutriScore(product.nutriments, product.category))
}

interface ProductLookupOptions {
  fetcher?: Fetcher
  storage?: LabelStorage
  timeoutMs?: number
  upcItemDbEndpoint?: URL
}

export interface ProviderError {
  source: DatabaseSource
  reason: FetchFailure
}

export type ProductLookupResult = { providerErrors: ProviderError[] } & (
  { status: 'found'; product: NormalizedProduct } |
  { status: 'not_found' | 'partial_outage' | 'invalid_barcode'; product: null }
)

export function createProductLookup({
  fetcher = globalThis.fetch.bind(globalThis),
  storage = createLabelStorage(),
  timeoutMs = 2200,
  upcItemDbEndpoint,
}: ProductLookupOptions = {}) {
  const get = makeJsonFetch(fetcher, timeoutMs)
  return {
    async lookup(input: string, format?: BarcodeFormat, refresh = false): Promise<ProductLookupResult> {
      const code = normalizeBarcode(input, format)
      const providerErrors: ProviderError[] = []
      if (!code) return { status: 'invalid_barcode', product: null, providerErrors }
      const custom = await storage.getCustomProduct(code.gtin).catch(() => undefined)
      if (custom) return { status: 'found', product: custom, providerErrors }
      const cached = await storage.getCachedProduct(code.gtin).catch(() => undefined)
      if (cached && !cached.stale && !refresh) return { status: 'found', product: cached.product, providerErrors }
      const preferences: UserPreferences = await storage.getPreferences().catch(() => ({}))
      const endpoint = upcItemDbEndpoint ?? parseUpcProxyUrl(preferences.corsProxyUrl ?? '')
      const providers: [DatabaseSource, (get: JsonFetch) => Promise<NormalizedProduct | null>][] = [
        ['open-food-facts', get => lookupOpenFoodFacts(code, get)],
        ['usda-fdc', get => lookupUsdaFdc(code, get, preferences.usdaApiKey)],
        ['open-products-facts', get => lookupOpenProductsFacts(code, get)],
      ]
      if (endpoint) providers.push(['upcitemdb', get => lookupUpcItemDb(code, get, endpoint)])

      let product: NormalizedProduct | null = null
      for (const [source, provider] of providers) {
        let failure: FetchFailure | undefined
        const result = await provider(makeJsonFetch(fetcher, timeoutMs, reason => { failure ??= reason }))
        if (failure) providerErrors.push({ source, reason: failure })
        if (!result) continue
        product = product ? merge(product, result) : result
        if (complete(product)) break
      }
      if (product) {
        if (cached) mergeField(product, cached.product, 'imageUrl')
        if (cached && !complete(product)) product = merge(product, cached.product)
        else await storage.putCachedProduct(product).catch(() => undefined)
      }
      product ??= cached?.product ?? null
      if (product) return { status: 'found', product, providerErrors }
      return { status: providerErrors.length ? 'partial_outage' : 'not_found', product: null, providerErrors }
    },
    async search(term: string) {
      const preferences: UserPreferences = await storage.getPreferences().catch(() => ({}))
      const [facts, usda] = await Promise.all([searchOpenFoodFacts(term, get), searchUsdaFdc(term, get, preferences.usdaApiKey)])
      const results = new Map<string, NormalizedProduct>()
      for (const item of [...facts, ...usda]) {
        const existing = results.get(item.barcode)
        results.set(item.barcode, existing ? merge(existing, item) : item)
      }
      return [...results.values()]
    },
    alternatives: (product: NormalizedProduct, weights?: ScoreWeights, goal?: ScoreGoal) => fetchBetterAlternatives(product, get, weights, goal),
  }
}
