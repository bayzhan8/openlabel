export type DatabaseSource = 'custom' | 'open-food-facts' | 'usda-fdc' | 'open-products-facts' | 'upcitemdb'
export type ProductCategory = 'general' | 'beverage' | 'water' | 'fat-oil-nuts-seeds' | 'cheese' | 'red-meat'
export type RiskTier = 'none' | 'limited' | 'moderate' | 'high'
export type NutriGrade = 'A' | 'B' | 'C' | 'D' | 'E'
export type Verdict = 'Excellent' | 'Good' | 'Poor' | 'Bad'
export type NutritionBasis = 'per100' | 'serving'
export type FoodFlag = 'gluten' | 'milk' | 'eggs' | 'peanuts' | 'tree-nuts' | 'soy' | 'sesame' | 'shellfish' | 'palm-oil' | 'artificial-sweeteners'

export interface Nutriments {
  energyKj?: number
  sugars?: number
  saturatedFat?: number
  totalFat?: number
  salt?: number
  fiber?: number
  protein?: number
  fvlPercent?: number
}

export interface AdditiveMatch {
  id: string
  name: string
  risk: RiskTier
  explanation: string
  citations: readonly string[]
  nonNutritiveSweetener?: boolean
  detectedBy?: ('taxonomy' | 'ingredient text')[]
}

export interface NormalizedProduct {
  /** Canonical, zero-padded GTIN-14. */
  barcode: string
  name?: string
  brand?: string
  quantity?: string
  servingSize?: string
  /** In g for mass-based nutrition or mL for volume-based nutrition. */
  servingQuantityG?: number
  imageUrl?: string
  category?: ProductCategory
  categories?: string[]
  ingredientsText?: string
  additivesTags?: string[]
  ingredientsAnalysisTags?: string[]
  labelsTags?: string[]
  allergens?: string[]
  organicLabels?: string[]
  nova?: number
  organicVerified?: boolean
  nutriments: Nutriments
  sources: Partial<Record<Exclude<keyof NormalizedProduct, 'barcode' | 'sources'> | `nutriments.${keyof Nutriments}`, DatabaseSource>>
}

export interface ScoreWeights {
  nutrition: number
  additives: number
  organic: number
}
export interface NutriScore {
  raw: number
  grade: NutriGrade
  negative: number
  positive: number
  missing: (keyof Nutriments)[]
}
export interface ScoreBreakdown {
  total: number | null
  verdict: Verdict | null
  nutriScore: NutriScore | null
  nutritionQuality: number | null
  additivesQuality: number
  organicQuality: number
  weighted: { nutrition: number | null; additives: number; organic: number }
  maximums: ScoreWeights
  additives: AdditiveMatch[]
  hasIngredientEvidence: boolean
  capped: boolean
}
export interface UserPreferences {
  weights?: ScoreWeights
  usdaApiKey?: string
  corsProxyUrl?: string
  flags?: FoodFlag[]
  showIngredientWatch?: boolean
  showMacroLens?: boolean
  nutritionBasis?: NutritionBasis
}
export interface ScanHistoryEntry {
  id: string
  barcode: string
  name?: string
  score?: number | null
  scannedAt: number
}
