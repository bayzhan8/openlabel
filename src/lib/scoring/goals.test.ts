import { expect, it } from 'vitest'
import type { NormalizedProduct, ScoreGoal } from '../../types/product'
import { goalNutrition } from './goals'
import { calculateOpenLabelScore } from './openlabel'
import { classifyProcessing, isProcessedMeat } from './processing'

const product: NormalizedProduct = {
  barcode: '03017620422003', nutriments: { energyKj: 836.8, sugars: 5, saturatedFat: 2, salt: 0.5, protein: 20, fiber: 4 },
  sources: {}, ingredientsText: 'chickpeas, water', nova: 1,
}

it.each([[1, 100], [2, 75], [3, 50], [4, 0]])('maps reported NOVA %i to %i quality', (group, quality) => {
  expect(classifyProcessing({ ...product, nova: group, ingredientsText: 'emulsifier' })).toEqual({ group, quality, estimated: false })
})

it.each([
  ['oats, modified maize starch', 4], ['chickpeas, glucose-fructose syrup', 4], ['soy protein isolate', 4],
  ['oats, natural flavourings', 4], ['cocoa, partially hydrogenated oils', 4], ['oats, sucralose', 4],
  ['tomatoes, salt', 3], ['olive oil', 2], ['vanilla beans, smoked paprika, champagne grapes', 1],
  ['no artificial colours, whole oats', 1], ['starch, sunflower seeds, sugar snap peas', 1],
])('estimates processing for %s', (ingredientsText, group) => {
  expect(classifyProcessing({ ...product, ingredientsText, nova: undefined })).toMatchObject({ estimated: true, group })
})

it('uses upstream markers if available and does not score invented processing without evidence', () => {
  const item = { ...product, nova: undefined, ingredientsText: undefined }
  expect(classifyProcessing(item)).toBeNull()
  expect(classifyProcessing({ ...item, novaMarkerGroup: 4 })).toEqual({ group: 4, quality: 0, estimated: true })
  expect(classifyProcessing({ ...item, ingredientsAnalysisTags: ['en:nova-3'] })).toMatchObject({ group: 3, estimated: true })
})

it.each([
  [{ name: 'Smoked turkey breast' }, true], [{ name: 'Pepperoni' }, true],
  [{ categories: ['en:prepared-meats'] }, true], [{ name: 'Turkey breast', additivesTags: ['en:e252'] }, true],
  [{ name: 'Champagne ham' }, true], [{ name: 'Champagne mustard' }, false],
  [{ name: 'Vegan sausage', categories: ['en:sausages', 'en:meat-substitutes'] }, false],
  [{ name: 'Plant-based hot dogs', additivesTags: ['en:e250'] }, false],
  [{ name: 'Turkey', additivesTags: ['en:e2520'] }, false], [{ name: 'Cheese', additivesTags: ['en:e251'] }, false],
  [{ name: 'Mushroom pizza', ingredientsText: 'dough, ham' }, false],
] satisfies [Partial<NormalizedProduct>, boolean][])('checks processed meat with %j', (fields, expected) => {
  expect(isProcessedMeat({ ...product, ...fields })).toBe(expected)
})

it('applies the processed meat cap even with exclusively organic weight', () => {
  expect(calculateOpenLabelScore({ ...product, name: 'Smoked turkey breast', organicVerified: true },
    { nutrition: 0, processing: 0, additives: 0, organic: 1 })).toMatchObject({ total: 49, capReasons: ['processed-meat'] })
})

it.each([
  ['general', 80], ['weight-loss', 71.75], ['muscle-gain', 87], ['blood-sugar', 76.25], ['heart-health', 76],
] satisfies [ScoreGoal, number][])('calculates %s nutrition from the documented formula', (goal, expected) => {
  expect(goalNutrition(80, product.nutriments, goal).quality).toBeCloseTo(expected)
})

it('renormalizes missing goal metrics, missing processing, and legacy weights', () => {
  expect(goalNutrition(80, { sugars: 5 }, 'blood-sugar').quality).toBe(80)
  expect(goalNutrition(80, {}, 'muscle-gain').quality).toBe(80)
  const missing = { ...product, nova: undefined, ingredientsText: undefined }
  expect(calculateOpenLabelScore(missing).maximums).toEqual({
    nutrition: expect.closeTo(62.5), processing: 0, additives: expect.closeTo(25), organic: expect.closeTo(12.5),
  })
  expect(calculateOpenLabelScore(missing, { nutrition: 0, processing: 1, additives: 0, organic: 0 })).toEqual(calculateOpenLabelScore(missing))
  expect(calculateOpenLabelScore(product, { nutrition: 60, additives: 30, organic: 10 }).maximums)
    .toEqual(calculateOpenLabelScore(product, { nutrition: 60, processing: 0, additives: 30, organic: 10 }).maximums)
})

it.each([
  ['general', 'sugars', 10], ['weight-loss', 'energyKj', 1673.6], ['muscle-gain', 'protein', 25],
  ['blood-sugar', 'sugars', 10], ['heart-health', 'salt', 1], ['heart-health', 'saturatedFat', 5],
] as const)('keeps %s bounded and monotonic when %s increases', (goal, key, raised) => {
  const score = (value: number) => calculateOpenLabelScore({ ...product, nutriments: { ...product.nutriments, [key]: value } }, undefined, goal).total!
  const initial = score(product.nutriments[key]!)
  for (const value of [raised, Number.MAX_VALUE]) {
    expect(score(value)).toBeGreaterThanOrEqual(0)
    expect(score(value)).toBeLessThanOrEqual(100)
  }
  if (goal === 'muscle-gain') expect(score(raised)).toBeGreaterThanOrEqual(initial)
  else expect(score(raised)).toBeLessThanOrEqual(initial)
})
