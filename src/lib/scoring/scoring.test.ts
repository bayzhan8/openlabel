import { expect, it } from 'vitest'
import type { NormalizedProduct, Nutriments, ProductCategory } from '../../types/product'
import { calculateNutriScore } from './nutriscore'
import { calculateOpenLabelScore } from './openlabel'

const base = { energyKj: 0, sugars: 0, saturatedFat: 0, salt: 0, protein: 0 }
function product(category: ProductCategory, nutrients: Nutriments, other: Partial<NormalizedProduct> = {}): NormalizedProduct {
  return { barcode: '00036000291452', category, nutriments: { ...base, ...nutrients }, sources: {}, ingredientsText: 'water', ...other }
}

it.each([
  ['water', product('water', {}, { nutriments: {} }), 0, 'A', 90, 'Excellent'],
  ['soda', product('beverage', { energyKj: 180, sugars: 11 }, { ingredientsText: 'water, sugar' }), 12, 'E', 47, 'Poor'],
  ['diet soda', product('beverage', {}, { ingredientsText: 'water, aspartame' }), 4, 'C', 53, 'Good'],
  ['olive oil', product('fat-oil-nuts-seeds', { totalFat: 100, saturatedFat: 14, fvlPercent: 100 }), 0, 'B', 77, 'Excellent'],
  ['whole-grain oats', product('general', { energyKj: 1550, sugars: 1, saturatedFat: 1.2, protein: 14, fiber: 10 }), -5, 'A', 83, 'Excellent'],
  ['sugary cereal', product('general', { energyKj: 1650, sugars: 35, saturatedFat: 2, salt: 0.8, protein: 8, fiber: 3 }), 18, 'D', 48, 'Poor'],
  ['cured meat', product('red-meat', { energyKj: 550, sugars: 2, saturatedFat: 1, salt: 1, protein: 20 }, { ingredientsText: 'pork, sodium nitrite' }), 3, 'C', 44, 'Poor'],
  ['organic yogurt', product('general', { energyKj: 260, sugars: 4.7, saturatedFat: 2, protein: 4 }, { organicVerified: true }), 1, 'B', 88, 'Excellent'],
] as const)('scores %s', (_name, item, raw, grade, total, verdict) => {
  const score = calculateOpenLabelScore(item)
  expect(score.nutriScore).toMatchObject({ raw, grade })
  expect(score).toMatchObject({ total, verdict })
})

it('does not score absent required values or impossible fat values', () => {
  expect(calculateOpenLabelScore(product('general', {}, { nutriments: { sugars: 0 } })).total).toBeNull()
  expect(calculateNutriScore({ ...base, totalFat: 0, saturatedFat: 2 }, 'fat-oil-nuts-seeds')).toBeNull()
})
it('reports missing optional nutrients and ingredient evidence', () => {
  expect(calculateOpenLabelScore(product('beverage', {}, { ingredientsText: undefined }))).toMatchObject({
    hasIngredientEvidence: false,
    nutriScore: { missing: ['fiber', 'fvlPercent'] },
  })
})
it('counts beverage sweetener points once, excluding alitame and sugar alcohols', () => {
  const beverage = (ingredientsText: string) => calculateOpenLabelScore(product('beverage', {}, { ingredientsText })).nutriScore?.raw
  expect(beverage('alitame, erythritol')).toBe(0)
  expect(beverage('sucralose, E 960 d')).toBe(4)
})
it('renormalizes preferences, floors penalties and caps high additives under all weights', () => {
  expect(calculateOpenLabelScore(product('water', {}), { nutrition: 12, additives: 0, organic: 0 }).total).toBe(100)
  expect(calculateOpenLabelScore(product('water', {}), { nutrition: 0, additives: 0, organic: 0 }).total).toBe(90)
  const item = product('general', {}, { ingredientsText: 'potassium bromate, titanium dioxide', organicVerified: true })
  expect(calculateOpenLabelScore(item, { nutrition: 0, additives: 0, organic: 1 })).toMatchObject({ total: 49, additivesQuality: 0, capped: true })
})
it('uses strict nutrient thresholds, including beverage FVL, except inclusive fat ratios', () => {
  expect(calculateNutriScore({ ...base, energyKj: 335, sugars: 3.4, saturatedFat: 1, salt: 0.2, protein: 2.4, fiber: 3, fvlPercent: 40 })?.raw).toBe(0)
  expect(calculateNutriScore({ ...base, energyKj: 335.1, sugars: 3.5, saturatedFat: 1.1, salt: 0.21 })?.raw).toBe(4)
  expect(calculateNutriScore({ ...base, fvlPercent: 80.1 }, 'beverage')?.raw).toBe(-6)
  expect(calculateNutriScore({ ...base, saturatedFat: 1, totalFat: 10 }, 'fat-oil-nuts-seeds')?.raw).toBe(1)
})
it('applies protein exclusion by category', () => {
  const input = { ...base, salt: 2.21, protein: 20, fvlPercent: 85 }
  expect(calculateNutriScore(input)?.raw).toBe(6)
  expect(calculateNutriScore(input, 'cheese')?.raw).toBe(-1)
  expect(calculateNutriScore(input, 'beverage')?.raw).toBe(-2)
  expect(calculateNutriScore({ ...base, totalFat: 50, salt: 1.41, protein: 20 }, 'fat-oil-nuts-seeds')?.raw).toBe(7)
})
it.each([[0, 'A'], [1, 'B'], [2, 'B'], [3, 'C'], [10, 'C'], [11, 'D'], [18, 'D'], [19, 'E']] as const)('solid raw %s has grade %s', (n, grade) =>
  expect(calculateNutriScore({ ...base, salt: n ? n / 5 + 0.01 : 0 })?.grade).toBe(grade))
it.each([[2, 'B'], [3, 'C'], [6, 'C'], [7, 'D'], [9, 'D'], [10, 'E']] as const)('drink raw %s has grade %s', (n, grade) =>
  expect(calculateNutriScore({ ...base, salt: n / 5 + 0.01 }, 'beverage')?.grade).toBe(grade))

function* profiles() {
  let seed = 0x5eed
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32
  for (let i = 0; i < 128; i++) {
    yield {
      energyKj: random() * 2600, sugars: random() * 35, saturatedFat: random() * 12,
      salt: random() * 3, protein: random() * 25, fiber: random() * 12,
      fvlPercent: random() * 100, totalFat: 20,
    }
  }
}

it('never increases scores when sugars, saturated fat, or salt rise', () => {
  for (const nutrients of profiles()) {
    for (const category of ['general', 'beverage', 'fat-oil-nuts-seeds', 'cheese', 'red-meat'] as const) {
      const initial = calculateOpenLabelScore(product(category, nutrients))
      for (const key of ['sugars', 'saturatedFat', 'salt'] as const) {
        const next = calculateOpenLabelScore(product(category, { ...nutrients, [key]: nutrients[key] + 4 }))
        expect(next.nutriScore!.raw).toBeGreaterThanOrEqual(initial.nutriScore!.raw)
        expect(next.total).toBeLessThanOrEqual(initial.total!)
      }
    }
  }
})

it('caps high-risk additive scores and preserves proportional weight normalization', () => {
  for (const nutrients of profiles()) {
    const item = product('general', nutrients, { additivesTags: ['en:e250'], organicVerified: true })
    const weights = { nutrition: nutrients.protein, additives: nutrients.sugars, organic: nutrients.salt }
    const score = calculateOpenLabelScore(item, weights)
    const scaled = calculateOpenLabelScore(item, { nutrition: weights.nutrition * 8, additives: weights.additives * 8, organic: weights.organic * 8 })
    expect(score.capped).toBe(true)
    expect(score.total).toBeGreaterThanOrEqual(0)
    expect(score.total).toBeLessThanOrEqual(49)
    expect(Object.values(score.maximums).reduce((sum, weight) => sum + weight, 0)).toBeCloseTo(100)
    expect(scaled).toEqual(score)
  }
})

it('rejects invalid required nutrients and bounds scores with extreme nutrients and weights', () => {
  for (const invalid of [NaN, -1, -Infinity, Infinity]) {
    expect(calculateOpenLabelScore(product('general', { sugars: invalid })).total).toBeNull()
    const item = product('general', { fiber: invalid })
    expect(calculateOpenLabelScore(item, { nutrition: invalid, additives: 2, organic: 3 })).toEqual(calculateOpenLabelScore(item))
  }
  for (const value of [0, Number.MIN_VALUE, Number.MAX_VALUE]) {
    const item = product('general', { sugars: value, saturatedFat: value, salt: value, energyKj: value, protein: value })
    const result = calculateOpenLabelScore(item, { nutrition: Number.MAX_VALUE, additives: Number.MAX_VALUE, organic: Number.MAX_VALUE })
    expect(result.total).toBeGreaterThanOrEqual(0)
    expect(result.total).toBeLessThanOrEqual(100)
  }
})
