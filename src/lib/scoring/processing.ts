import type { NormalizedProduct, ScoreBreakdown } from '../../types/product'

const processingQuality = [100, 75, 50, 0]
const group = (value?: number) => Number.isInteger(value) && value! >= 1 && value! <= 4 ? value : undefined
const clean = (value = '') => value.normalize('NFKC').toLowerCase().replace(/[‐‑–—-]/g, ' ')
const meatFree = /\b(?:vegan|vegetarian|meatless|plant based|meat free|meat substitutes?|mock meat|imitation (?:meat|bacon|ham|sausage))\b/
const processedCategory = /^(?:processed meats?|prepared meats?|cured meats?|smoked meats?|deli meats?|bacon|hams?|salamis?|sausages?|hot dogs?|pepperoni|jerky|luncheon meats?|charcuterie)(?: |$)/
const namedProcessed = /\b(?:bacon|ham|salami|sausages?|hot dogs?|pepperoni|jerky|deli meat|luncheon meat|charcuterie)\b/
const meatType = /\b(?:meats?|pork|beef|chicken|turkey|duck|lamb|venison|poultry)\b/
const curing = /\b(?:cured|smoked|corned|salted|dried)\b/
const nitrite = /\b(?:e\s*25[012]|e\s*249|(?:sodium|potassium) (?:nitrite|nitrate))\b/
const ultra = /\b(?:flavou?rings?|(?:natural|artificial|added) flavou?rs?|emulsifiers?|modified (?:(?:corn|food|maize|potato|tapioca|wheat) )?starch(?:es)?|high fructose corn syrup|hfcs|(?:glucose fructose|fructose glucose) syrup|hydrogenated (?:(?:vegetable|palm|soy(?:bean)?|rapeseed|sunflower|coconut) )?(?:oils?|fats?)|(?:protein isolates?|isolate(?:d)? (?:soy |whey |pea )?protein)|sweeteners?|aspartame|acesulfame k|sucralose|saccharin|steviol glycosides|(?:artificial|added|food) colou?rs?|colou?rings?|colou?rants?|red 40|yellow [56]|maltodextrin|lecithins?)\b/
const culinary = /^(?:(?:sea |kosher |table |iodi[sz]ed )?salt|(?:cane |brown |white )?sugar|(?:extra virgin |virgin )?(?:olive|sunflower|rapeseed|canola|vegetable|coconut|sesame) oil|butter|honey)$/

export function isProcessedMeat(product: NormalizedProduct): boolean {
  const name = clean(product.name)
  const categories = (product.categories ?? []).map(tag => clean(tag.replace(/^[a-z]{2}:/i, '')))
  const labels = (product.labelsTags ?? []).map(tag => clean(tag.replace(/^[a-z]{2}:/i, '')))
  if ([name, ...categories, ...labels].some(value => meatFree.test(value) || /\b(?:bacon|ham|sausage) (?:flavou?r(?:ed|ing)?|style)\b/.test(value))) return false
  if (categories.some(value => processedCategory.test(value)) || namedProcessed.test(name) || (curing.test(name) && meatType.test(name))) return true
  const meat = product.category === 'red-meat' || meatType.test(name) || categories.some(value => meatType.test(value))
  return meat && [clean(product.ingredientsText), ...(product.additivesTags ?? []).map(value => clean(value))].some(value => nitrite.test(value))
}

export function classifyProcessing(product: NormalizedProduct, processedMeat = isProcessedMeat(product)): ScoreBreakdown['processing'] {
  const reported = group(product.nova)
  if (reported) return { group: reported, quality: processingQuality[reported - 1], estimated: false }
  const markers = (product.ingredientsAnalysisTags ?? []).flatMap(tag => {
    const match = /^(?:[a-z]{2}:)?nova(?:-group)?-([1-4])$/i.exec(tag)
    return match ? [Number(match[1])] : []
  })
  let estimate = Math.max(group(product.novaMarkerGroup) ?? 0, ...markers)
  if (!estimate) {
    const ingredients = clean(product.ingredientsText).trim()
    if (!ingredients) return null
    const positive = ingredients.replace(/\b(?:no|without|free from) [^,;.]*/g, '')
    const parts = positive.split(/[,;]/).map(part => part.trim().replace(/[.!]$/, '')).filter(Boolean)
    estimate = ultra.test(positive) ? 4 : processedMeat ? 3 :
      parts.length && parts.every(part => culinary.test(part)) ? 2 : parts.some(part => culinary.test(part)) ? 3 : 1
  }
  return { group: estimate, quality: processingQuality[estimate - 1], estimated: true }
}
