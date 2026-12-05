import type { NutriGrade, Nutriments, NutriScore, ProductCategory } from '../../types/product'

const steps = (count: number, step: number) => Array.from({ length: count }, (_, i) => (i + 1) * step)
const thresholds = {
  energy: steps(10, 335),
  drinkEnergy: [30, 90, 150, 210, 240, 270, 300, 330, 360, 390],
  fatEnergy: steps(10, 120),
  sugars: [3.4, 6.8, 10, 14, 17, 20, 24, 27, 31, 34, 37, 41, 44, 48, 51],
  drinkSugars: [0.5, 2, 3.5, 5, 6, 7, 8, 9, 10, 11],
  saturates: steps(10, 1),
  ratio: [10, 16, 22, 28, 34, 40, 46, 52, 58, 64],
  salt: Array.from({ length: 20 }, (_, i) => (i + 1) / 5),
  fiber: [3, 4.1, 5.2, 6.3, 7.4],
  protein: [2.4, 4.8, 7.2, 9.6, 12, 14, 17],
  drinkProtein: [1.2, 1.5, 1.8, 2.1, 2.4, 2.7, 3],
  fvl: [40, 60, 80, 80, 80],
  drinkFvl: [40, 40, 60, 60, 80, 80],
}

const points = (value: number, cuts: number[], inclusive = false) =>
  cuts.filter(cut => inclusive ? value >= cut : value > cut).length

function gradeFor(raw: number, category: ProductCategory): NutriGrade {
  if (category === 'beverage') {
    return raw <= 2 ? 'B' : raw <= 6 ? 'C' : raw <= 9 ? 'D' : 'E'
  }
  return raw <= (category === 'fat-oil-nuts-seeds' ? -6 : 0) ? 'A' :
    raw <= 2 ? 'B' : raw <= 10 ? 'C' : raw <= 18 ? 'D' : 'E'
}

const value = (n: number | undefined) => n !== undefined && Number.isFinite(n) && n >= 0 ? n : undefined

export function calculateNutriScore(n: Nutriments, category: ProductCategory = 'general', hasSweetener = false): NutriScore | null {
  if (category === 'water') return { raw: 0, grade: 'A', negative: 0, positive: 0, missing: [] }
  const drink = category === 'beverage'
  const fat = category === 'fat-oil-nuts-seeds'
  const saturated = value(n.saturatedFat)
  const sugars = value(n.sugars)
  const salt = value(n.salt)
  const protein = value(n.protein)
  if (saturated === undefined || sugars === undefined || salt === undefined || protein === undefined) return null
  const totalFat = value(n.totalFat)
  const energy = fat ? saturated * 37 : value(n.energyKj)
  if (energy === undefined || (fat && (totalFat === undefined || totalFat < saturated))) return null
  const fiber = value(n.fiber)
  const fvl = n.fvlPercent !== undefined && n.fvlPercent <= 100 ? value(n.fvlPercent) : undefined
  const missing: NutriScore['missing'] = []
  if (fiber === undefined) missing.push('fiber')
  if (fvl === undefined) missing.push('fvlPercent')

  const negative = points(energy, fat ? thresholds.fatEnergy : drink ? thresholds.drinkEnergy : thresholds.energy)
    + points(sugars, drink ? thresholds.drinkSugars : thresholds.sugars)
    + (fat ? points(totalFat ? saturated * 100 / totalFat : 0, thresholds.ratio, true) : points(saturated, thresholds.saturates))
    + points(salt, thresholds.salt)
    + (drink && hasSweetener ? 4 : 0)
  const proteinAllowed = drink || category === 'cheese' || negative < (fat ? 7 : 11)
  const proteinPoints = points(protein, drink ? thresholds.drinkProtein : thresholds.protein)
  const positive = points(fiber ?? 0, thresholds.fiber) + points(fvl ?? 0, drink ? thresholds.drinkFvl : thresholds.fvl)
    + (proteinAllowed ? Math.min(proteinPoints, category === 'red-meat' ? 2 : 7) : 0)
  const raw = negative - positive
  return { raw, grade: gradeFor(raw, category), negative, positive, missing }
}
