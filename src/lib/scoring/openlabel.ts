import type { NormalizedProduct, ProductCategory, RiskTier, ScoreBreakdown, ScoreWeights, Verdict } from '../../types/product'
import { parseAdditives } from './additives'
import { calculateNutriScore } from './nutriscore'

const defaults: ScoreWeights = { nutrition: 60, additives: 30, organic: 10 }
const penalties: Record<RiskTier, number> = { none: 0, limited: 6, moderate: 15, high: 30 }

function weightsFor(input: ScoreWeights): ScoreWeights {
  const { nutrition, additives, organic } = input
  const max = Math.max(nutrition, additives, organic)
  if (!Number.isFinite(max) || max <= 0 || Math.min(nutrition, additives, organic) < 0) return weightsFor(defaults)
  const components = [nutrition / max, additives / max, organic / max]
  const sum = components.reduce((total, current) => total + current, 0)
  return { nutrition: components[0] / sum, additives: components[1] / sum, organic: components[2] / sum }
}

const general = [[-17, 100], [0, 84], [2, 76], [10, 50], [11, 49], [18, 30], [55, 0]]
const fats = [[-17, 100], [-6, 84], [2, 76], [10, 50], [11, 49], [18, 30], [55, 0]]
const drinks = [[-18, 90], [2, 76], [6, 50], [7, 49], [9, 30], [54, 0]]

export function nutritionQuality(raw: number, category: ProductCategory = 'general'): number {
  if (category === 'water') return 100
  const knots = category === 'beverage' ? drinks : category === 'fat-oil-nuts-seeds' ? fats : general
  if (raw <= knots[0][0]) return knots[0][1]
  for (let i = 1; i < knots.length; i++) {
    const [right, low] = knots[i]
    if (raw <= right) {
      const [left, high] = knots[i - 1]
      return high + (low - high) * (raw - left) / (right - left)
    }
  }
  return 0
}

function verdictFor(score: number): Verdict {
  return score >= 75 ? 'Excellent' : score >= 50 ? 'Good' : score >= 25 ? 'Poor' : 'Bad'
}

export function calculateOpenLabelScore(product: NormalizedProduct, input: ScoreWeights = defaults): ScoreBreakdown {
  const weights = weightsFor(input)
  const additives = parseAdditives(product.ingredientsText, product.additivesTags)
  const nutriScore = calculateNutriScore(product.nutriments, product.category, additives.some(item => item.nonNutritiveSweetener))
  const nutrition = nutriScore ? nutritionQuality(nutriScore.raw, product.category) : null
  const additivesQuality = Math.max(0, 30 - additives.reduce((total, item) => total + penalties[item.risk], 0)) / 30 * 100
  const organicQuality = product.organicVerified ? 100 : 0
  const weighted = {
    nutrition: nutrition === null ? null : nutrition * weights.nutrition,
    additives: additivesQuality * weights.additives,
    organic: organicQuality * weights.organic,
  }
  const capped = nutriScore?.grade === 'D' || nutriScore?.grade === 'E' || additives.some(item => item.risk === 'high')
  const total = weighted.nutrition === null ? null :
    Math.min(capped ? 49 : 100, Math.round(weighted.nutrition + weighted.additives + weighted.organic))

  return {
    total, verdict: total === null ? null : verdictFor(total), nutriScore,
    nutritionQuality: nutrition, additivesQuality, organicQuality, weighted, additives, capped,
    maximums: { nutrition: weights.nutrition * 100, additives: weights.additives * 100, organic: weights.organic * 100 },
    hasIngredientEvidence: Boolean(product.ingredientsText?.trim() || product.additivesTags !== undefined),
  }
}
