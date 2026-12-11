import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import { createLabelStorage } from '../storage/idb'
import { createProductLookup } from './waterfall'

const upc = '036000291452'
const gtin = '00036000291452'
const response = (body: unknown) => Response.json(body)
const nutrition = { 'energy-kj_100g': 420, sugars_100g: 3, 'saturated-fat_100g': 0, salt_100g: 0, proteins_100g: 5 }
let n = 0
const storage = () => createLabelStorage(`waterfall-${++n}`)

it.each(['503', 'network', 'timeout'] as const)('uses Search-a-licious when primary OFF search fails: %s', async failure => {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.hostname === 'world.openfoodfacts.org') {
      if (failure === 'network') throw new TypeError('Failed to fetch')
      if (failure === 'timeout') return new Promise<Response>(() => {})
      return new Response(null, { status: 503 })
    }
    if (url.hostname === 'api.nal.usda.gov') return response({ foods: [] })
    return response({ hits: [
      { code: upc, product_name: 'Oat cereal', brands: ['xx:test-brand'], nutriments: nutrition },
      { code: gtin, product_name: 'Duplicate' }, { code: 'invalid', product_name: 'Invalid' },
    ] })
  })
  const lookup = createProductLookup({ fetcher, storage: storage(), timeoutMs: 30 })
  expect(await lookup.search(' oats & milk ')).toMatchObject([
    { barcode: gtin, name: 'Oat cereal', brand: 'test brand', sources: { name: 'open-food-facts' } },
  ])
  const fallback = fetcher.mock.calls.map(([input]) => new URL(String(input))).find(url => url.hostname === 'search.openfoodfacts.org')
  expect(fallback?.pathname).toBe('/search')
  expect(fallback?.searchParams.get('q')).toBe('oats & milk')
})

it('does not query Search-a-licious when the primary endpoint returns an empty result', async () => {
  const fetcher = vi.fn(async (input: RequestInfo | URL) =>
    String(input).includes('usda.gov') ? response({ foods: [] }) : response({ products: [] }))
  expect(await createProductLookup({ fetcher, storage: storage() }).search('nothing')).toEqual([])
  expect(fetcher.mock.calls.map(([input]) => new URL(String(input)).hostname).sort())
    .toEqual(['api.nal.usda.gov', 'world.openfoodfacts.org'])
})

it('short-circuits a complete OFF result and caches across UPC/EAN representations', async () => {
  const fetcher = vi.fn(async () => response({ status: 1, code: upc, product: {
    product_name: 'Test pasta', ingredients_text: 'wheat', nutriments: { ...nutrition, fat_100g: 5, carbohydrates_100g: 40, 'carbohydrates-total_100g': 45 }, labels_tags: ['en:usda-organic'],
    packagings: [{ shape: 'en:food-can' }],
    serving_size: '1 bowl (30 g)', serving_quantity: '30', ingredients_analysis_tags: ['en:vegetarian'],
    nova_groups_markers: { '4': [['additives', 'en:e322']], '3': [['ingredients', 'en:sugar']] },
  } }))
  const lookup = createProductLookup({ fetcher, storage: storage() })
  expect((await lookup.lookup(upc)).product).toMatchObject({
    name: 'Test pasta', barcode: gtin, organicVerified: true, servingSize: '1 bowl (30 g)', servingQuantityG: 30,
    labelsTags: ['en:usda-organic'], ingredientsAnalysisTags: ['en:vegetarian'], novaMarkerGroup: 4,
    sources: { servingSize: 'open-food-facts', servingQuantityG: 'open-food-facts', labelsTags: 'open-food-facts', ingredientsAnalysisTags: 'open-food-facts', novaMarkerGroup: 'open-food-facts' },
  })
  expect((await lookup.lookup('0' + upc)).product).toMatchObject({ name: 'Test pasta' })
  expect((await lookup.lookup(upc)).product).toMatchObject({
    packagingMaterials: ['Metal can'], nutriments: { totalFat: 5, carbohydrates: 40, totalCarbohydrates: 45 },
    sources: { packagingMaterials: 'open-food-facts', 'nutriments.carbohydrates': 'open-food-facts' },
  })
  expect(fetcher).toHaveBeenCalledWith(expect.stringContaining('packaging_materials_tags,packagings,packaging_tags'), expect.anything())
  expect(fetcher).toHaveBeenCalledTimes(1)
})
it('merges nutrition and ingredients from exact USDA results without replacing OFF values', async () => {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes('openfoodfacts')) return response({ status: 1, code: upc, product: {
      product_name: 'Priority name', nutriments: { sugars_100g: 0 }, serving_size: '1 bowl',
    } })
    return response({ foods: [
      { gtinUpc: '012345000058', description: 'Wrong match' },
      { gtinUpc: '0' + upc, description: 'Lower priority', ingredients: 'oats', servingSize: 50, servingSizeUnit: 'g',
        labelNutrients: { calories: { value: 100 }, saturatedFat: { value: 1 }, sugars: { value: 12 }, sodium: { value: 100 }, protein: { value: 5 }, carbohydrates: { value: 15 } } },
    ] })
  })
  const lookup = createProductLookup({ fetcher, storage: storage() })
  expect((await lookup.lookup(upc)).product).toMatchObject({
    name: 'Priority name', ingredientsText: 'oats', nutriments: { energyKj: 836.8, saturatedFat: 2, salt: 0.5, protein: 10, sugars: 0 },
    servingSize: '50 g', servingQuantityG: 50,
    sources: { name: 'open-food-facts', ingredientsText: 'usda-fdc', 'nutriments.sugars': 'open-food-facts', 'nutriments.protein': 'usda-fdc', servingSize: 'usda-fdc', servingQuantityG: 'usda-fdc' },
  })
  expect(fetcher.mock.calls[1][0]).toContain('api_key=DEMO_KEY')
  expect((await lookup.lookup(upc)).product?.nutriments.totalCarbohydrates).toBe(30)
})
it('tries alternate UPC-A form and falls through CORS and rate-limit failures to UPC metadata', async () => {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes('usda.gov')) throw new TypeError('Failed to fetch')
    if (url.includes('openproductsfacts')) return new Response(null, { status: 429 })
    if (url.includes('upcitemdb') && url.endsWith(upc)) return response({ items: [{ upc, title: 'UPC product', brand: 'Trial' }] })
    return response({ status: 0 })
  })
  const lookup = createProductLookup({ fetcher, storage: storage(), upcItemDbEndpoint: new URL('https://upcitemdb.test/lookup') })
  expect(await lookup.lookup('0' + upc)).toMatchObject({
    status: 'found', product: { name: 'UPC product', sources: { name: 'upcitemdb' } },
    providerErrors: [{ source: 'usda-fdc', reason: 'network' }, { source: 'open-products-facts', reason: 'http_429' }],
  })
  expect(fetcher.mock.calls.some(([url]) => String(url).includes('/product/' + upc))).toBe(true)
})
it('times out a provider that ignores abort and proceeds to the next DB', async () => {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).includes('openfoodfacts')) return new Promise<Response>(() => {})
    if (String(input).includes('openproductsfacts')) return response({ status: 1, code: upc, product: { product_name: 'Other DB' } })
    return response({ foods: [] })
  })
  const lookup = createProductLookup({ fetcher, storage: storage(), timeoutMs: 10 })
  expect(await lookup.lookup(upc)).toMatchObject({
    status: 'found', product: { name: 'Other DB' }, providerErrors: [{ source: 'open-food-facts', reason: 'timeout' }],
  })
})
it('reports a definitive miss and does not contact UPCitemdb without a proxy', async () => {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const { hostname } = new URL(String(input))
    if (hostname === 'world.openfoodfacts.org') return Response.json({ status: 0 }, { status: 404 })
    if (hostname === 'api.nal.usda.gov') return response({ foods: [] })
    if (hostname === 'world.openproductsfacts.org') return response({ status: 0 })
    throw new Error('Unexpected provider')
  })
  expect(await createProductLookup({ fetcher, storage: storage() }).lookup(upc)).toEqual({
    status: 'not_found', product: null, providerErrors: [],
  })
})
it('reports an outage when no product is available and providers return errors', async () => {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).includes('openfoodfacts')) return new Response('busy', { status: 503 })
    if (String(input).includes('usda.gov')) return response({ unexpected: [] })
    return response({ status: 0 })
  })
  expect(await createProductLookup({ fetcher, storage: storage() }).lookup(upc)).toEqual({
    status: 'partial_outage', product: null,
    providerErrors: [{ source: 'open-food-facts', reason: 'http_503' }, { source: 'usda-fdc', reason: 'invalid_response' }],
  })
})
it('preserves stale on network failure and allows custom entries to take precedence', async () => {
  const db = storage()
  const product = { barcode: gtin, name: 'Saved', nutriments: {}, sources: {} }
  await db.putCachedProduct(product, 0)
  const fetcher = vi.fn(async () => { throw new TypeError('offline') })
  const lookup = createProductLookup({ fetcher, storage: db, timeoutMs: 10 })
  expect((await lookup.lookup(upc)).product).toEqual(product)
  expect(await db.getCachedProduct(gtin)).toMatchObject({ stale: true })
  await db.putCustomProduct({ ...product, name: 'Mine' })
  const before = fetcher.mock.calls.length
  expect((await lookup.lookup(upc)).product).toMatchObject({ name: 'Mine' })
  expect(fetcher).toHaveBeenCalledTimes(before)
})
it('preserves an image from a lower-priority source and through an image-less refresh', async () => {
  const db = storage()
  const imageUrl = 'https://images.openproductsfacts.org/product.jpg'
  let refreshed = false
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes('openfoodfacts')) return response({ status: 1, product: {
      code: upc, product_name: 'Cereal', ...(refreshed ? { ingredients_text: 'Oats', nutriments: nutrition } : {}),
    } })
    if (url.includes('openproductsfacts') && !refreshed) return response({ status: 1, product: { code: upc, image_url: imageUrl } })
    return response({ foods: [] })
  })
  const lookup = createProductLookup({ fetcher, storage: db })
  const visual = { imageUrl, sources: { imageUrl: 'open-products-facts' } }
  expect(await lookup.lookup(upc)).toMatchObject({ product: visual })
  refreshed = true
  expect(await lookup.lookup(upc, undefined, true)).toMatchObject({ product: visual })
  expect(await db.getCachedProduct(gtin)).toMatchObject({ product: visual, stale: false })
})
it('filters out the scanned product, duplicates, and malformed alternatives', async () => {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    expect(new URL(String(input)).searchParams.get('categories_tags')).toBe('en:cereal')
    return response({ products: [
      { code: '0' + upc, product_name: 'Original' },
      { code: '96385074', product_name: 'Other', ingredients_text: 'Oats', nutriments: nutrition },
      { code: '00000096385074', product_name: 'Other duplicated' },
      { code: 'bad', product_name: 'Invalid' },
    ] })
  })
  const lookup = createProductLookup({ fetcher, storage: storage() })
  expect(await lookup.alternatives({
    barcode: gtin, categories: ['en:cereal'], ingredientsText: 'Sodium nitrite',
    nutriments: { energyKj: 420, sugars: 3, saturatedFat: 0, salt: 0, protein: 5 },
    sources: { categories: 'open-food-facts' },
  })).toMatchObject([{ product: { name: 'Other' }, delta: expect.any(Number) }])
})
it('searches OFF and USDA and deduplicates their normalized hits by barcode', async () => {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).includes('usda.gov')) {
      expect(new URL(String(input)).searchParams.get('query')).toBe('oats & seeds')
      return response({ foods: [{ gtinUpc: '0' + upc, description: 'Duplicate', brandOwner: 'Maker' },
        { gtinUpc: '96385074', description: 'Seeds' }] })
    }
    expect(new URL(String(input)).searchParams.get('search_terms')).toBe('oats & seeds')
    return response({ products: [{ code: upc, product_name: 'Oats' }] })
  })
  expect(await createProductLookup({ fetcher, storage: storage() }).search('oats & seeds')).toMatchObject([
    { barcode: gtin, name: 'Oats', brand: 'Maker' }, { name: 'Seeds' },
  ])
})
