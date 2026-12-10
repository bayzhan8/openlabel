import { normalizeBarcode } from '../barcode'
import type { NormalizedBarcode } from '../barcode'
import type { Nutriments, ProductCategory } from '../../types/product'
import { list, number, record, scale, sourced, text } from './shared'
import type { JsonFetch } from './shared'

const base = 'https://api.nal.usda.gov/fdc/v1'
const nutrientIds: Record<string, [keyof Nutriments, number]> = {
  '1008': ['energyKj', 4.184], '1062': ['energyKj', 1],
  '1003': ['protein', 1], '1004': ['totalFat', 1], '1079': ['fiber', 1],
  '1005': ['totalCarbohydrates', 1],
  '2000': ['sugars', 1], '1063': ['sugars', 1], '1258': ['saturatedFat', 1], '1093': ['salt', 0.0025],
}
const servingKeys: Record<string, [keyof Nutriments, number]> = {
  calories: ['energyKj', 4.184], protein: ['protein', 1], fat: ['totalFat', 1],
  carbohydrates: ['totalCarbohydrates', 1],
  fiber: ['fiber', 1], sugars: ['sugars', 1], saturatedFat: ['saturatedFat', 1], sodium: ['salt', 0.0025],
}

function nutrients(food: Record<string, unknown>, serving?: number): Nutriments {
  const result: Nutriments = {}
  for (const raw of list(food.foodNutrients)) {
    const item = record(raw)
    const id = String(item.nutrientId ?? record(item.nutrient).id)
    const mapping = nutrientIds[id]
    if (!mapping) continue
    const [key, factor] = mapping
    const value = scale(number(item.value ?? item.amount), factor)
    if (value !== undefined && (result[key] === undefined || id === '1062')) result[key] = value
  }
  if (!serving) return result
  const label = record(food.labelNutrients)
  for (const [source, [target, factor]] of Object.entries(servingKeys)) {
    if (result[target] !== undefined) continue
    const amount = scale(number(record(label[source]).value), factor * 100 / serving)
    if (amount !== undefined) result[target] = amount
  }
  return result
}

const beverageCategories = /^(?:soda|soft drinks|fruit juice|beverages|other beverages|sports drinks|energy drinks|milk|plant based milk)$/i
function classify(category: string | undefined, ingredients: string | undefined): ProductCategory | undefined {
  if (!category) return undefined
  if (/^(?:water|bottled water)$/i.test(category) && /^(?:(?:purified|mineral|spring|carbonated) )?water\.?$/i.test(ingredients ?? '')) return 'water'
  if (beverageCategories.test(category)) return 'beverage'
  if (/^(?:cheese|cheeses)$/i.test(category)) return 'cheese'
  if (/^(?:fats & oils|nuts & seeds)$/i.test(category)) return 'fat-oil-nuts-seeds'
}

export async function lookupUsdaFdc(code: NormalizedBarcode, get: JsonFetch, apiKey = 'DEMO_KEY') {
  const queries = code.queries.filter(query => query !== code.gtin || code.queries.length === 1)
  for (const query of queries) {
    const params = new URLSearchParams({ api_key: apiKey.trim() || 'DEMO_KEY', query, dataType: 'Branded', pageSize: '25' })
    const result = record(await get(`${base}/foods/search?${params}`, { validate: value => Array.isArray(record(value).foods) }))
    for (const raw of list(result.foods)) {
      const hit = record(raw)
      if (hit.dataType !== undefined && hit.dataType !== 'Branded') continue
      const barcode = text(hit.gtinUpc)
      if (!barcode || (barcode !== query && normalizeBarcode(barcode)?.gtin !== code.gtin)) continue
      const fdcId = number(hit.fdcId)
      let food = hit
      if (fdcId && !hit.labelNutrients && (!hit.ingredients || !list(hit.foodNutrients).length)) {
        const detailParams = new URLSearchParams({ api_key: apiKey.trim() || 'DEMO_KEY' })
        const detail = record(await get(`${base}/food/${fdcId}?${detailParams}`))
        const detailBarcode = text(detail.gtinUpc)
        if (!detailBarcode || normalizeBarcode(detailBarcode)?.gtin === code.gtin) food = { ...hit, ...detail }
      }
      const product = usdaProduct(food, code.gtin)
      if (product) return product
    }
  }
  return null
}

function usdaProduct(food: Record<string, unknown>, gtin: string) {
  const ingredientsText = text(food.ingredients)
  const category = text(food.brandedFoodCategory) ?? text(food.foodCategory)
  const serving = number(food.servingSize)
  const unit = text(food.servingSizeUnit)
  const normalizedUnit = unit?.toLowerCase()
  const measure = ['g', 'grm'].includes(normalizedUnit ?? '') ? 'g' :
    ['ml', 'mlt'].includes(normalizedUnit ?? '') ? 'mL' : undefined
  const servingQuantityG = serving && measure ? serving : undefined
  return sourced(gtin, 'usda-fdc', {
    name: text(food.description),
    brand: text(food.brandName) ?? text(food.brandOwner),
    quantity: text(food.packageWeight) ?? text(food.packageSize),
    servingSize: serving && unit ? `${serving} ${measure ?? unit}` : undefined,
    servingQuantityG,
    category: classify(category, ingredientsText),
    ingredientsText,
    nutriments: nutrients(food, servingQuantityG),
  })
}

export async function searchUsdaFdc(term: string, get: JsonFetch, apiKey = 'DEMO_KEY') {
  if (!term.trim()) return []
  const params = new URLSearchParams({ api_key: apiKey.trim() || 'DEMO_KEY', query: term.trim(), dataType: 'Branded', pageSize: '20' })
  return list(record(await get(`${base}/foods/search?${params}`)).foods).flatMap(raw => {
    const hit = record(raw)
    const gtin = normalizeBarcode(text(hit.gtinUpc) ?? '')?.gtin
    if (!gtin || (hit.dataType && hit.dataType !== 'Branded')) return []
    const product = usdaProduct(hit, gtin)
    return product?.name ? [product] : []
  })
}
