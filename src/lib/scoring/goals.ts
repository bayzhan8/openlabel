import type { Nutriments, ScoreGoal } from '../../types/product'

export const goalNames: Record<ScoreGoal, string> = {
  general: 'General health', 'weight-loss': 'Weight loss', 'muscle-gain': 'Muscle gain',
  'blood-sugar': 'Blood sugar', 'heart-health': 'Heart health',
}

type Metric = 'energy' | 'sugars' | 'proteinDensity' | 'protein' | 'fiber' | 'salt' | 'saturatedFat'
type Factor = [Metric, number, number, 'lower' | 'higher']
const factors: Record<ScoreGoal, Factor[]> = {
  general: [],
  'weight-loss': [['energy', 400, 45, 'lower'], ['sugars', 25, 20, 'lower'], ['proteinDensity', 10, 15, 'higher'], ['fiber', 8, 20, 'higher']],
  'muscle-gain': [['proteinDensity', 10, 70, 'higher'], ['protein', 25, 30, 'higher']],
  'blood-sugar': [['sugars', 25, 75, 'lower'], ['fiber', 8, 25, 'higher']],
  'heart-health': [['salt', 2, 40, 'lower'], ['saturatedFat', 10, 40, 'lower'], ['fiber', 8, 20, 'higher']],
}
const valid = (value: number | undefined): value is number => value !== undefined && Number.isFinite(value) && value >= 0

export function goalNutrition(general: number, nutriments: Nutriments, goal: ScoreGoal) {
  const { energyKj, protein } = nutriments
  const energy = valid(energyKj) ? energyKj / 4.184 : undefined
  const proteinDensity = energy && valid(protein) ? Math.min(Number.MAX_VALUE, protein / energy * 100) : undefined
  const amounts = { ...nutriments, energy, proteinDensity }
  const metrics = factors[goal].flatMap(([metric, limit, weight, direction]) => {
    const value = amounts[metric]
    if (!valid(value)) return []
    const ratio = Math.min(1, value / limit)
    return [{ metric, value, weight, quality: (direction === 'lower' ? 1 - ratio : ratio) * 100 }]
  })
  const sum = metrics.reduce((total, metric) => total + metric.weight, 0)
  const quality = sum ? (general + metrics.reduce((total, metric) => total + metric.quality * metric.weight, 0) / sum) / 2 : general
  return { quality, metrics }
}
