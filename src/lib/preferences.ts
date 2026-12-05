import type { FoodFlag, NormalizedProduct } from '../types/product'
import { parseAdditives } from './scoring/additives'

export const flags: { id: FoodFlag; name: string; match: RegExp }[] = [
  { id: 'gluten', name: 'Gluten', match: /\b(gluten|wheat|barley|rye|spelt|malt)\b/i },
  { id: 'milk', name: 'Milk', match: /\b(milk|whey|casein|caseinates?|buttermilk|cheeses?|cream|butter|lactose)\b/i },
  { id: 'eggs', name: 'Eggs', match: /\b(eggs?|albumen|ovalbumin)\b/i },
  { id: 'peanuts', name: 'Peanuts', match: /\b(peanuts?|groundnuts?|arachis)\b/i },
  { id: 'tree-nuts', name: 'Tree Nuts', match: /\b(tree[ -]nuts|almonds?|cashews?|hazelnuts?|walnuts?|pecans?|pistachios?|macadamias?|brazil[ -]nuts?|nuts)\b/i },
  { id: 'soy', name: 'Soy', match: /\b(soy|soya|soybeans?|edamame|tofu)\b/i },
  { id: 'sesame', name: 'Sesame', match: /\b(sesame|tahini)\b/i },
  { id: 'shellfish', name: 'Shellfish', match: /\b(shellfish|crustaceans?|molluscs?|shrimp|prawns?|crabs?|lobsters?|clams?|oysters?|mussels?|scallops?)\b/i },
  { id: 'palm-oil', name: 'Palm Oil', match: /\bpalm(?:[ -]kernel)?[ -](?:oil|olein|stearin|fat)\b/i },
  { id: 'artificial-sweeteners', name: 'Artificial Sweeteners', match: /\bartificial[ -]sweeteners?\b/i },
]

export function matchingFlags(product: NormalizedProduct, enabled: FoodFlag[] = []) {
  const tags = product.allergens?.join(' ').replaceAll('-', ' ') ?? ''
  const raw = (product.ingredientsText ?? '').replace(/\b(?:cocoa|cacao|shea|peanut|almond|cashew) butter\b|\b(?:oat|soy|soya|almond|coconut|rice) milk\b|\bcream of tartar\b/gi, ' ')
  const sweeteners = new Set(['e950', 'e951', 'e952', 'e954', 'e955', 'e956', 'e959', 'e961', 'e962', 'e969'])
  return flags.filter(flag => enabled.includes(flag.id) && (
    flag.match.test(tags) || flag.match.test(raw) ||
    (flag.id === 'artificial-sweeteners' && parseAdditives(product.ingredientsText, product.additivesTags).some(item => sweeteners.has(item.id)))
  ))
}
