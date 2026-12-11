import { expect, it, vi } from 'vitest'
import type { NormalizedProduct } from '../../types/product'
import { normalizeBarcode } from '../barcode'
import { fetchBetterAlternatives, lookupOpenFoodFacts, searchOpenFoodFacts } from './openFoodFacts'
import { lookupOpenProductsFacts } from './openProductsFacts'

const base: NormalizedProduct = {
  barcode: '3017620422003', categories: ['en:foods', 'en:spreads', 'en:hazelnut-spreads'],
  sources: { categories: 'open-food-facts' }, ingredientsText: 'Sodium nitrite',
  nutriments: { energyKj: 420, sugars: 3, saturatedFat: 0, salt: 0, protein: 5 },
}
const weights = { nutrition: 0, additives: 100, organic: 0 }
const codes = ['96385074', '3068320055008', '5449000000996', '036000291452']
const candidate = (code: string, ingredients_text = 'Oats') => ({
  code, product_name: code, ingredients_text,
  nutriments: { 'energy-kj_100g': 420, sugars_100g: 3, 'saturated-fat_100g': 0, salt_100g: 0, proteins_100g: 5 },
})
const imageFields = ['image_front_url', 'image_front_small_url', 'image_url', 'image_small_url', 'selected_images']
const photo = 'https://images.openfoodfacts.org/products/photo.jpg'

it.each([
  [{ selected_images: { front: { display: { fr: 'https://example.test/other.jpg', en: photo } } }, image_front_small_url: 'https://example.test/small.jpg' }, photo],
  [{ image_front_url: 'https://', selected_images: { front: { display: { fr: photo, en: 'javascript:example' } } } }, photo],
  [{ image_front_url: 'http://images.openfoodfacts.org/products/photo.jpg' }, photo],
  [{ image_front_url: 'http://example.test/insecure.jpg', image_url: photo }, photo],
  [{ image_front_small_url: photo }, photo],
  [{ selected_images: { front: { small: { fr: photo } } } }, photo],
  [{ image_small_url: photo }, photo],
])('falls back to the best valid product image for %j', async (fields, expected) => {
  const get = vi.fn<(url: string) => Promise<unknown>>(async () => ({ status: 1, product: { ...candidate(codes[0]), ...fields } }))
  const code = normalizeBarcode(codes[0])!
  for (const lookup of [lookupOpenFoodFacts, lookupOpenProductsFacts]) {
    expect(await lookup(code, get)).toMatchObject({ imageUrl: expected })
  }
  for (const [url] of get.mock.calls) {
    expect(new URL(url).searchParams.get('fields')?.split(',')).toEqual(expect.arrayContaining(imageFields))
  }
})

it('requests and uses image fallbacks in search and better alternatives', async () => {
  const get = vi.fn<(url: string) => Promise<unknown>>(async () => ({ products: [{ ...candidate(codes[0]), image_url: photo }] }))
  expect(await searchOpenFoodFacts('Oats', get)).toMatchObject([{ imageUrl: photo }])
  expect(await fetchBetterAlternatives(base, get, weights)).toMatchObject([{ product: { imageUrl: photo } }])
  for (const [url] of get.mock.calls) {
    expect(new URL(url).searchParams.get('fields')?.split(',')).toEqual(expect.arrayContaining(imageFields))
  }
})

it('starts at the most specific category and stops when there are four higher scores', async () => {
  const get = vi.fn(async () => ({ products: codes.map(code => candidate(code)) }))
  expect(await fetchBetterAlternatives(base, get, weights)).toHaveLength(4)
  expect(get).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('categories_tags=en%3Ahazelnut-spreads'))
})

it('falls back when candidates are invalid or insufficient, deduplicates, and orders exact deltas under current weights', async () => {
  const get = vi.fn(async (url: string) => {
    const category = new URL(url).searchParams.get('categories_tags')
    if (category === 'en:hazelnut-spreads') return { products: [candidate(codes[0], 'Red 40'), candidate(base.barcode), candidate('bad')] }
    if (category === 'en:spreads') return { products: [candidate(codes[0]), candidate(codes[1]), candidate(codes[2], 'Sodium nitrite')] }
    return { products: [] }
  })
  const results = await fetchBetterAlternatives(base, get, weights)
  expect(get.mock.calls.map(([url]) => new URL(url).searchParams.get('categories_tags')))
    .toEqual(['en:hazelnut-spreads', 'en:spreads', 'en:foods'])
  expect(results.map(({ product, delta }) => [product.name, delta])).toEqual([[codes[1], 100], [codes[0], 50]])
})

it('does not fetch when Open Food Facts categories are absent, the score is unknown, or the score is already excellent', async () => {
  const get = vi.fn()
  expect(await fetchBetterAlternatives({ ...base, sources: {} }, get, weights)).toEqual([])
  expect(await fetchBetterAlternatives({ ...base, nutriments: {} }, get, weights)).toEqual([])
  expect(await fetchBetterAlternatives({ ...base, ingredientsText: 'Oats' }, get, weights)).toEqual([])
  expect(await fetchBetterAlternatives({ ...base, categories: undefined }, get, weights)).toEqual([])
  expect(get).not.toHaveBeenCalled()
})

it('offers an alternative only under the goal that makes it higher-scoring', async () => {
  const weights = { nutrition: 1, processing: 0, additives: 0, organic: 0 }
  const product = { ...base, ingredientsText: 'oats', nutriments: {
    energyKj: 836.8, sugars: 10, saturatedFat: 2, salt: 0, protein: 10,
  } }
  const get = vi.fn(async () => ({ products: [{ ...candidate(codes[0]), nutriments: {
    'energy-kj_100g': 836.8, sugars_100g: 10, 'saturated-fat_100g': 2, salt_100g: 0, proteins_100g: 11,
  } }] }))
  expect(await fetchBetterAlternatives(product, get, weights)).toEqual([])
  // A 4.7-point increase on the goal scale contributes 2.35 points before each score is rounded.
  expect(await fetchBetterAlternatives(product, get, weights, 'muscle-gain')).toMatchObject([{ delta: 2 }])
})
