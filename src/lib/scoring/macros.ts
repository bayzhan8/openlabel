import type { NormalizedProduct, Nutriments } from '../../types/product'

function nonnegative(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value) && value >= 0
}

export function perServing(nutriments: Nutriments, quantity: number | undefined): Nutriments | undefined {
  if (!nonnegative(quantity) || quantity === 0) return
  const result: Nutriments = {}
  for (const key of Object.keys(nutriments) as (keyof Nutriments)[]) {
    const value = nutriments[key]
    if (nonnegative(value)) result[key] = key === 'fvlPercent' ? value : value * (quantity / 100)
  }
  return result
}

export function macroLens({ nutriments, category, nova }: NormalizedProduct) {
  const { energyKj, protein, sugars } = nutriments
  const energyKcal = nonnegative(energyKj) ? energyKj / 4.184 : 0
  const density = energyKcal > 0 && nonnegative(protein) ? (protein / energyKcal) * 100 : undefined
  const proteinPer100Kcal = nonnegative(density) ? density : undefined
  const proteinCaloriePct = proteinPer100Kcal === undefined ? undefined : proteinPer100Kcal * 4
  const proteinTag = proteinPer100Kcal === undefined ? undefined :
    proteinPer100Kcal >= 10 ? 'High protein density' : proteinPer100Kcal >= 5 ? 'Good protein' : undefined
  const beverage = category === 'beverage' || category === 'water'
  const sugarThreshold = beverage ? 7.5 : 15
  return {
    proteinPer100Kcal, proteinCaloriePct, proteinTag, sugarThreshold,
    highSugar: nonnegative(sugars) && sugars >= sugarThreshold,
    ultraProcessed: nova === 4,
  }
}
