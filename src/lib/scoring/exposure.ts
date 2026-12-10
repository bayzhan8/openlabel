import type { NormalizedProduct } from '../../types/product'

const foodContact = 'https://www.efsa.europa.eu/en/topics/topic/food-contact-materials'
export const packagingNotes: Record<string, { text: string; source: string; url: string }> = {
  Plastic: { text: 'Plastic intended to contact food is assessed for the transfer of substances under its intended conditions of use.', source: 'EFSA', url: foodContact },
  'Metal can': { text: 'Some food and drink cans have an internal coating; a metal can tag does not identify its lining.', source: 'FDA', url: 'https://www.fda.gov/food/food-packaging-other-substances-come-contact-food-information-consumers/bisphenol-bpa-use-food-contact-application' },
  Metal: { text: 'Metals are among the materials used in food-contact packaging.', source: 'EFSA', url: foodContact },
  Glass: { text: 'Glass is a food-contact material; lids and seals may use different materials.', source: 'EFSA', url: foodContact },
  Carton: { text: 'Paper and board food-contact packaging can be combined with other materials.', source: 'EFSA', url: foodContact },
  'Paper / cardboard': { text: 'Paper and board are used as food-contact materials.', source: 'EFSA', url: foodContact },
  Wood: { text: 'Wood is among the materials used in contact with food.', source: 'EFSA', url: foodContact },
}

const notes = {
  arsenic: {
    id: 'arsenic', title: 'Inorganic arsenic', summary: 'Arsenic (rice)',
    text: 'Rice and rice products can contain inorganic arsenic; FDA has an action level for infant rice cereal.',
    source: 'FDA', url: 'https://www.fda.gov/food/environmental-contaminants-food/arsenic-food',
  },
  mercury: {
    id: 'mercury', title: 'Mercury', summary: 'Mercury (fish)',
    text: 'Mercury levels vary by fish species and type; FDA and EPA publish fish choices for children and people who are pregnant or breastfeeding.',
    source: 'FDA / EPA', url: 'https://www.epa.gov/mercury/guidelines-eating-fish-contain-mercury',
  },
  'cocoa-metals': {
    id: 'cocoa-metals', title: 'Lead and cadmium', summary: 'Lead & cadmium (cocoa)',
    text: 'Lead and cadmium have been measured at varying levels in cocoa and dark chocolate.',
    source: 'FDA', url: 'https://www.fda.gov/food/environmental-contaminants-food/lead-food-and-foodwares',
  },
}

const riceDerivative = /\brice\s+(?:(?:wine|bran)\s+)?(?:vinegars?|bran oil|oils?|syrups?|starch(?:es)?|extracts?|protein(?: concentrate| isolate)?|wines?)\b/g
const fishName = /\b(?:fish(?:es)?|tun(?:a|as)|albacore|skipjack|bigeye|yellowfin|swordfish|mackerel|sharks?|tilefish|salmon|sardines?|anchov(?:y|ies)|cod|pollock|trout|halibut|herring|tilapia|catfish)\b/
const fishDerivative = /\b(?:fish|shark|cod(?: liver)?|salmon|tuna)\s+(?:oils?|gelatin|gelatine|collagen|sauces?)\b|\bfish\s+(?:substitutes?|alternatives?|flavou?ring|flavou?red)\b/g
const fakeFish = /\b(?:plant based|vegan|vegetarian|imitation|gumm(?:y|ies)|candy|candies|crackers?)\b/
const cocoa = /\b(?:cocoa|cacao)\b/
const cocoaButter = /\b(?:cocoa|cacao)\s+(?:butters?|extracts?|flavou?ring|flavou?r(?:ed)?)\b/g

export function categoryExposure(product: Pick<NormalizedProduct, 'name' | 'ingredientsText'> & {
  categories?: readonly string[]
}) {
  const words = (value: string) => value.toLowerCase().replace(/^[a-z]{2}:/, '').replace(/[-_]/g, ' ')
  const name = words(product.name ?? '')
  const categories = (product.categories ?? []).map(words)
  const ingredients = words(product.ingredientsText ?? '')
  const entries = [name, ...categories, ingredients]
  const result: (typeof notes)[keyof typeof notes][] = []
  if (entries.some(value => /\brice\b/.test(value.replace(riceDerivative, '')))) result.push(notes.arsenic)
  if ((!fakeFish.test(name) && [name, ...categories].some(value => fishName.test(value.replace(fishDerivative, '')))) ||
    fishName.test(ingredients.replace(fishDerivative, ''))) result.push(notes.mercury)
  const dark = [name, ...categories].some(value => /\bdark chocolates?\b/.test(value))
  const otherChocolate = [name, ...categories].some(value => /\b(?:milk|white) chocolates?\b/.test(value))
  if (dark || (!otherChocolate && entries.some(value => cocoa.test(value.replace(cocoaButter, ''))))) result.push(notes['cocoa-metals'])
  return result
}
