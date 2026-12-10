import type { NormalizedProduct } from '../../types/product'

type Match =
  | { id: 'fat-sugars'; fat: number; sugars: number }
  | { id: 'fat-sodium'; fat: number; sodium: number }
  | { id: 'carbs-sodium'; carbs: number; sodium: number }

function valid(value?: number): value is number {
  return value !== undefined && Number.isFinite(value) && value >= 0
}

export function hyperpalatable({ nutriments, category, categories, name }:
  Pick<NormalizedProduct, 'nutriments' | 'category' | 'categories' | 'name'>):
  { status: 'yes'; matches: Match[] } | { status: 'no' } | { status: 'unknown'; reason: 'liquid' | 'nutrition' } {
  if (category === 'beverage' || category === 'water' ||
    /\b(?:infant|baby)[ -]formulas?\b/i.test([name, ...(categories ?? [])].join(' '))) {
    return { status: 'unknown', reason: 'liquid' }
  }
  const { energyKj, totalFat, sugars: sugarG, carbohydrates, totalCarbohydrates, fiber, salt } = nutriments
  if (!valid(energyKj) || energyKj === 0) return { status: 'unknown', reason: 'nutrition' }
  const kcal = energyKj / 4.184
  const percent = (grams: number, factor: number) => Number((grams * factor * 100 / kcal).toPrecision(15))
  const fat = valid(totalFat) ? percent(totalFat, 9) : undefined
  const sugars = valid(sugarG) ? percent(sugarG, 4) : undefined
  const sodium = valid(salt) ? salt / 2.5 : undefined
  const carbG = valid(carbohydrates) ? carbohydrates :
    valid(totalCarbohydrates) && valid(fiber) ? Math.max(0, totalCarbohydrates - fiber) : undefined
  const carbs = valid(carbG) && valid(sugarG) ? percent(Math.max(0, carbG - sugarG), 4) : undefined
  const matches: Match[] = []
  if (fat !== undefined && sugars !== undefined && fat > 20 && sugars > 20) matches.push({ id: 'fat-sugars', fat, sugars })
  if (fat !== undefined && sodium !== undefined && fat > 25 && sodium >= 0.3) matches.push({ id: 'fat-sodium', fat, sodium })
  if (carbs !== undefined && sodium !== undefined && carbs > 40 && sodium >= 0.2) matches.push({ id: 'carbs-sodium', carbs, sodium })
  if (matches.length) return { status: 'yes', matches }
  if (fat !== undefined && sugars !== undefined && sodium !== undefined && carbs !== undefined) return { status: 'no' }
  return { status: 'unknown', reason: 'nutrition' }
}
