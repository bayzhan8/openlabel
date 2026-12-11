export type DatabaseSource = 'custom' | 'open-food-facts' | 'usda-fdc' | 'open-products-facts' | 'upcitemdb'
export type ProductCategory = 'general' | 'beverage' | 'water' | 'fat-oil-nuts-seeds' | 'cheese' | 'red-meat'
export type RiskTier = 'none' | 'limited' | 'moderate' | 'high'
export type NutriGrade = 'A' | 'B' | 'C' | 'D' | 'E'
export type Verdict = 'Excellent' | 'Good' | 'Poor' | 'Bad'
export type NutritionBasis = 'per100' | 'serving'
export type ScoreGoal = 'general' | 'weight-loss' | 'muscle-gain' | 'blood-sugar' | 'heart-health'
export type ScoreCap = 'high-risk-additive' | 'nutri-score' | 'processed-meat'
export type FoodFlag = 'gluten' | 'milk' | 'eggs' | 'peanuts' | 'tree-nuts' | 'soy' | 'sesame' | 'shellfish' | 'palm-oil' | 'artificial-sweeteners'

export interface Nutriments {
  energyKj?: number
  sugars?: number
  saturatedFat?: number
  totalFat?: number
  carbohydrates?: number
  totalCarbohydrates?: number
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
  packagingMaterials?: string[]
  ingredientsText?: string
  additivesTags?: string[]
  ingredientsAnalysisTags?: string[]
  labelsTags?: string[]
  allergens?: string[]
  organicLabels?: string[]
  nova?: number
  novaMarkerGroup?: number
  organicVerified?: boolean
  nutriments: Nutriments
  sources: Partial<Record<Exclude<keyof NormalizedProduct, 'barcode' | 'sources'> | `nutriments.${keyof Nutriments}`, DatabaseSource>>
}

export interface ScoreWeights {
  nutrition: number
  processing?: number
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
  goal: ScoreGoal
  processing: { group: number; quality: number; estimated: boolean } | null
  additivesQuality: number
  organicQuality: number
  weighted: { nutrition: number | null; processing: number | null; additives: number; organic: number }
  maximums: Required<ScoreWeights>
  additives: AdditiveMatch[]
  hasIngredientEvidence: boolean
  capped: boolean
  capReasons: ScoreCap[]
}
export interface UserPreferences {
  weights?: ScoreWeights
  goal?: ScoreGoal
  usdaApiKey?: string
  corsProxyUrl?: string
  flags?: FoodFlag[]
  showIngredientWatch?: boolean
  showMacroLens?: boolean
  showExposureNotes?: boolean
  nutritionBasis?: NutritionBasis
}
export interface ScanHistoryEntry extends Pick<NormalizedProduct, 'name' | 'imageUrl' | 'category' | 'categories'> {
  id: string
  barcode: string
  score?: number | null
  goal?: ScoreGoal
  scannedAt: number
}
