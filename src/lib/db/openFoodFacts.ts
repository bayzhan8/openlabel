import { normalizeBarcode } from '../barcode'
import type { NormalizedBarcode } from '../barcode'
import type { NormalizedProduct, ScoreGoal, ScoreWeights } from '../../types/product'
import { calculateOpenLabelScore } from '../scoring/openlabel'
import { packagingMaterials } from './packaging'
import { classify, imageUrl, list, number, record, scale, sourced, strings, text } from './shared'
import type { JsonFetch } from './shared'

const base = 'https://world.openfoodfacts.org'
const fields = 'code,product_name,product_name_en,brands,quantity,serving_size,serving_quantity,serving_quantity_unit,image_front_url,image_front_small_url,image_url,image_small_url,selected_images,ingredients_text,ingredients_text_en,additives_tags,ingredients_analysis_tags,allergens_tags,categories_tags,labels_tags,nova_group,nova_groups_markers,packaging_materials_tags,packagings,packaging_tags,nutriments,nutriscore'
const certifications = new Set(['en:usda-organic', 'en:eu-organic', 'en:canada-organic', 'en:ab-agriculture-biologique', 'en:japanese-organic-jas', 'en:soil-association-organic'])

function factsImage(product: Record<string, unknown>) {
  const front = record(record(product.selected_images).front)
  const display = record(front.display)
  const small = record(front.small)
  return [product.image_front_url, display.en, ...Object.values(display), product.image_url,
    product.image_front_small_url, small.en, ...Object.values(small), product.image_small_url]
    .map(imageUrl).find(Boolean)
}

function factsProduct(product: Record<string, unknown>, gtin: string, source: 'open-food-facts' | 'open-products-facts'): NormalizedProduct | null {
  const categories = strings(product.categories_tags)
  const labels = strings(product.labels_tags)
  const analysis = strings(product.ingredients_analysis_tags)
  const allergens = strings(product.allergens_tags)
  const organicLabels = labels.filter(label => certifications.has(label))
  const nova = number(product.nova_group)
  const markers = record(product.nova_groups_markers)
  const novaMarkerGroup = [4, 3, 2, 1].find(group => list(markers[String(group)])
    .some(marker => Array.isArray(marker) && marker.length === 2 && marker.every(value => Boolean(text(value)))))
  const category = classify(categories)
  const servingSize = text(product.serving_size)
  const serving = number(product.serving_quantity)
  const servingUnit = text(product.serving_quantity_unit)?.toLowerCase() ??
    servingSize?.match(/\d\s*(ml|g)\b/i)?.[1].toLowerCase()
  const basisUnit = category === 'beverage' || category === 'water' ? 'ml' : 'g'
  const servingQuantityG = serving && (!servingUnit || servingUnit === basisUnit) ? serving : undefined
  const n = record(product.nutriments)
  const nutri2023 = record(record(record(product.nutriscore)['2023']).data)
  return sourced(gtin, source, {
    name: text(product.product_name_en) ?? text(product.product_name),
    brand: text(product.brands) ?? (strings(product.brands).map(tag => tag.replace(/^[a-z]{2}:/, '').replaceAll('-', ' ')).join(', ') || undefined),
    quantity: text(product.quantity),
    imageUrl: factsImage(product),
    servingSize: servingSize ?? (servingQuantityG ? `${servingQuantityG} ${basisUnit === 'ml' ? 'mL' : 'g'}` : undefined),
    servingQuantityG,
    category,
    categories: categories.length ? categories : undefined,
    packagingMaterials: packagingMaterials(product),
    ingredientsText: text(product.ingredients_text_en) ?? text(product.ingredients_text),
    additivesTags: Array.isArray(product.additives_tags) && product.additives_tags.length ? strings(product.additives_tags) : undefined,
    ingredientsAnalysisTags: analysis.length ? analysis : undefined,
    labelsTags: labels.length ? labels : undefined,
    allergens: allergens.length ? allergens : undefined,
    nova: nova && Number.isInteger(nova) && nova <= 4 ? nova : undefined,
    novaMarkerGroup,
    organicLabels: organicLabels.length ? organicLabels : undefined,
    organicVerified: organicLabels.length ? true : undefined,
    nutriments: {
      energyKj: number(n['energy-kj_100g']) ?? number(n.energy_100g) ?? scale(number(n['energy-kcal_100g']), 4.184),
      sugars: number(n.sugars_100g),
      saturatedFat: number(n['saturated-fat_100g']),
      totalFat: number(n.fat_100g),
      carbohydrates: number(n.carbohydrates_100g),
      totalCarbohydrates: number(n['carbohydrates-total_100g']),
      salt: number(n.salt_100g) ?? scale(number(n.sodium_100g), 2.5),
      fiber: number(n.fiber_100g),
      protein: number(n.proteins_100g),
      fvlPercent: number(n['fruits-vegetables-legumes_100g']) ?? number(nutri2023.fruits_vegetables_legumes),
    },
  })
}

export async function fetchFactsProduct(code: NormalizedBarcode, get: JsonFetch, source: 'open-food-facts' | 'open-products-facts', host: string) {
  for (const query of code.queries) {
    const result = record(await get(`${host}/api/v2/product/${query}.json?fields=${fields}`, {
      isMiss: status => status === 404,
      validate: value => {
        const response = record(value)
        return response.status === 0 || (response.status === 1 && Object.keys(record(response.product)).length > 0)
      },
    }))
    const product = record(result.product)
    const returned = text(product.code) ?? text(result.code)
    if (result.status !== 1 || (returned && normalizeBarcode(returned)?.gtin !== code.gtin && returned !== query)) continue
    const normalized = factsProduct(product, code.gtin, source)
    if (normalized) return normalized
  }
  return null
}

export function lookupOpenFoodFacts(code: NormalizedBarcode, get: JsonFetch) {
  return fetchFactsProduct(code, get, 'open-food-facts', base)
}

function searchProducts(products: unknown[], excluded?: string) {
  const seen = new Set([excluded])
  return products.flatMap(item => {
    const product = record(item)
    const barcode = normalizeBarcode(text(product.code) ?? '')?.gtin
    if (!barcode || seen.has(barcode)) return []
    const hit = factsProduct(product, barcode, 'open-food-facts')
    if (!hit?.name) return []
    seen.add(barcode)
    return [hit]
  })
}

export async function searchOpenFoodFacts(term: string, get: JsonFetch) {
  const query = term.trim()
  if (!query) return []
  const params = new URLSearchParams({ search_terms: query, search_simple: '1', action: 'process', json: '1', page_size: '20', fields })
  const primary = record(await get(`${base}/cgi/search.pl?${params}`))
  if (Array.isArray(primary.products)) return searchProducts(primary.products)
  const fallback = new URLSearchParams({ q: query, page_size: '20', fields })
  const response = record(await get(`https://search.openfoodfacts.org/search?${fallback}`))
  return searchProducts(list(response.hits))
}

export interface BetterAlternative {
  product: NormalizedProduct
  delta: number
}

export async function fetchBetterAlternatives(product: NormalizedProduct, get: JsonFetch, weights?: ScoreWeights, goal?: ScoreGoal): Promise<BetterAlternative[]> {
  const score = calculateOpenLabelScore(product, weights, goal).total
  if (product.sources.categories !== 'open-food-facts' || score === null || score >= 75) return []
  const categories = [...new Set((product.categories ?? []).map(tag => tag.trim()).filter(Boolean).reverse())]
  const seen = new Set<string>()
  const results: BetterAlternative[] = []
  for (const category of categories) {
    const params = new URLSearchParams({ categories_tags: category, page_size: '24', fields })
    const response = record(await get(`${base}/api/v2/search?${params}`))
    for (const candidate of searchProducts(list(response.products), normalizeBarcode(product.barcode)?.gtin)) {
      if (seen.has(candidate.barcode)) continue
      const candidateScore = calculateOpenLabelScore(candidate, weights, goal).total
      if (candidateScore === null || candidateScore <= score) continue
      seen.add(candidate.barcode)
      results.push({ product: candidate, delta: candidateScore - score })
    }
    if (results.length >= 4) break
  }
  return results.sort((a, b) => b.delta - a.delta).slice(0, 4)
}
