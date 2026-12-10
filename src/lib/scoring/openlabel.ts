import type { NormalizedProduct, ProductCategory, RiskTier, ScoreBreakdown, ScoreCap, ScoreGoal, ScoreWeights, Verdict } from '../../types/product'
import { parseAdditives } from './additives'
import { goalNutrition } from './goals'
import { calculateNutriScore } from './nutriscore'
import { classifyProcessing, isProcessedMeat } from './processing'

export const defaultWeights: Required<ScoreWeights> = { nutrition: 50, processing: 20, additives: 20, organic: 10 }
export const scoreComponents = ['nutrition', 'processing', 'additives', 'organic'] as const
const penalties: Record<RiskTier, number> = { none: 0, limited: 6, moderate: 15, high: 30 }

export function configuredWeights(input?: ScoreWeights): Required<ScoreWeights> {
  if (!input) return defaultWeights
  const weights = { ...input, processing: input.processing ?? 0 }
  const values = scoreComponents.map(key => weights[key])
  return values.some(value => !Number.isFinite(value) || value < 0) || !values.some(Boolean) ? defaultWeights : weights
}

export function normalizedWeights(input?: ScoreWeights, processingAvailable = true): Required<ScoreWeights> {
  const weights = { ...configuredWeights(input) }
  if (!processingAvailable) weights.processing = 0
  const max = Math.max(...scoreComponents.map(key => weights[key]))
  if (max === 0) return normalizedWeights(defaultWeights, processingAvailable)
  const sum = scoreComponents.reduce((total, key) => total + weights[key] / max, 0)
  for (const key of scoreComponents) weights[key] = (weights[key] / max) / sum
  return weights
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

export function calculateOpenLabelScore(product: NormalizedProduct, input?: ScoreWeights, goal: ScoreGoal = 'general'): ScoreBreakdown {
  const processedMeat = isProcessedMeat(product)
  const processing = classifyProcessing(product, processedMeat)
  const weights = normalizedWeights(input, processing !== null)
  const additives = parseAdditives(product.ingredientsText, product.additivesTags)
  const nutriScore = calculateNutriScore(product.nutriments, product.category, additives.some(item => item.nonNutritiveSweetener))
  const nutrition = nutriScore ? goalNutrition(nutritionQuality(nutriScore.raw, product.category), product.nutriments, goal).quality : null
  const additivesQuality = Math.max(0, 30 - additives.reduce((total, item) => total + penalties[item.risk], 0)) / 30 * 100
  const organicQuality = product.organicVerified ? 100 : 0
  const weighted = {
    nutrition: nutrition === null ? null : nutrition * weights.nutrition,
    processing: processing === null ? null : processing.quality * weights.processing,
    additives: additivesQuality * weights.additives,
    organic: organicQuality * weights.organic,
  }
  const capReasons: ScoreCap[] = []
  if (additives.some(item => item.risk === 'high')) capReasons.push('high-risk-additive')
  if (nutriScore?.grade === 'D' || nutriScore?.grade === 'E') capReasons.push('nutri-score')
  if (processedMeat) capReasons.push('processed-meat')
  const capped = capReasons.length > 0
  const total = weighted.nutrition === null ? null :
    Math.min(capped ? 49 : 100, Math.round(weighted.nutrition + (weighted.processing ?? 0) + weighted.additives + weighted.organic))

  return {
    total, verdict: total === null ? null : verdictFor(total), nutriScore,
    nutritionQuality: nutrition, goal, processing, additivesQuality, organicQuality, weighted, additives, capped, capReasons,
    maximums: { nutrition: weights.nutrition * 100, processing: weights.processing * 100, additives: weights.additives * 100, organic: weights.organic * 100 },
    hasIngredientEvidence: Boolean(product.ingredientsText?.trim() || product.additivesTags !== undefined),
  }
}
