import { expect, it } from 'vitest'
import type { Nutriments, ProductCategory } from '../../types/product'
import { macroLens, perServing } from './macros'

const lens = (nutriments: Nutriments, category?: ProductCategory, nova?: number) =>
  macroLens({ barcode: '', sources: {}, nutriments, category, nova })

it.each([
  [0, undefined], [4.999, undefined], [5, 'Good protein'], [9.999, 'Good protein'], [10, 'High protein density'],
])('calculates protein density and percentage from %s g of protein per 100 kcal', (protein, proteinTag) => {
  const result = lens({ energyKj: 418.4, protein })
  expect(result.proteinPer100Kcal).toBeCloseTo(protein)
  expect(result.proteinCaloriePct).toBeCloseTo(protein * 4)
  expect(result.proteinTag).toBe(proteinTag)
})

it.each([0, undefined, NaN, Infinity, -1])('does not calculate protein density for unusable energy: %s', energyKj => {
  expect(lens({ energyKj, protein: 20 })).toMatchObject({ proteinPer100Kcal: undefined, proteinCaloriePct: undefined, proteinTag: undefined })
  expect(lens({ energyKj: 418.4 })).toMatchObject({ proteinPer100Kcal: undefined })
})

it('scales amounts without rounding or changing percentages; leaves missing values missing', () => {
  const result = perServing({ energyKj: 418.4, protein: 12.34, sugars: 0, fvlPercent: 40, fiber: NaN }, 30)
  expect(result?.energyKj).toBeCloseTo(125.52)
  expect(result?.protein).toBeCloseTo(3.702)
  expect(result).toMatchObject({ sugars: 0, fvlPercent: 40 })
  expect(result).not.toHaveProperty('fiber')
  expect(result).not.toHaveProperty('salt')
  expect(perServing({ protein: 10 }, 250)?.protein).toBe(25)
})

it.each([undefined, 0, -1, Infinity, NaN])('rejects invalid serving quantity: %s', amount => {
  expect(perServing({ protein: 10 }, amount)).toBeUndefined()
})

it('uses inclusive, category-specific sugar thresholds and reports NOVA 4 independently', () => {
  expect(lens({ sugars: 14.99 }, 'general', 4)).toMatchObject({ highSugar: false, ultraProcessed: true })
  expect(lens({ sugars: 15 }, 'general', 3)).toMatchObject({ highSugar: true, ultraProcessed: false })
  expect(lens({ sugars: 7.49 }, 'beverage').highSugar).toBe(false)
  expect(lens({ sugars: 7.5 }, 'beverage').highSugar).toBe(true)
  expect(lens({ sugars: 7.5 }, 'water').highSugar).toBe(true)
  expect(lens({}, 'beverage').highSugar).toBe(false)
})
