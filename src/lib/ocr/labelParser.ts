import type { Nutriments } from '../../types/product'

const kjPerKcal = 4.184
const digit = '[0-9OoIl]'
const amount = digit + '+(?:\\s*[.,]\\s*' + digit + '+)?'
const valueToken = new RegExp('^[\\s:|=/–—]*(' + amount + ')(?![0-9OoIl]|[.,]\\d)\\s*(kcal|k\\s*j|mg|ml|g|%)?(?![a-z\\d])', 'i')
const metricServing = new RegExp('(?:^|[\\s(])(' + amount + ')\\s*(g|ml)\\b', 'i')
const basisPattern = /\b(?:per\s*)?100\s*(g|ml)\b|\b(?:per|amount\s+per)\s+(?:serving|portion)\b/gi
const nutrientLabels = /\b(?:calories\s+from\s+fat|calories|energy|total\s+sugars?|added\s+sugars?|sugars?|saturated\s+fat|saturates?|unsaturated\s+fat|trans\s+fat|total\s+fat|fat|salt|sodium|dietary\s+fib(?:er|re)|fib(?:er|re)|protein|includes|(?:total\s+)?carbohydrates?|cholesterol|potassium|vitamin\s+\w+|calcium|iron)\b/gi
const ingredientBlock = /\bingredients?\s*:\s*([\s\S]*?)(?=\b(?:contains\s*:|(?:may contain|distributed by|manufactured by|nutrition facts|nutrition(?:al)? information)\b)|\n[ \t]*(?:USDA|certified)\s+organic\b|$)/i

function quantity(text: string): number {
  return Number(text.replace(/[oO]/g, '0').replace(/[ilI]/g, '1').replace(/\s/g, '').replace(',', '.'))
}

function rounded(value: number): number {
  return Number(value.toPrecision(12))
}

function values(text: string) {
  const found: { value: number; unit: string }[] = []
  let input = text.replace(/^[\s:|=–—]+/, '').split('\n')[0]
  while (input) {
    const match = valueToken.exec(input)
    if (!match) break
    const unit = match[2]?.toLowerCase().replace(/\s/g, '') ?? ''
    const value = quantity(match[1])
    if (unit !== '%' && Number.isFinite(value)) found.push({ value, unit })
    input = input.slice(match[0].length)
  }
  return found
}

interface ExtractedNutrition {
  energyKcal?: number
  energyKj?: number
  sugarsG?: number
  saturatedFatG?: number
  saltG?: number
  fiberG?: number
  proteinG?: number
  fatG?: number
  carbohydratesG?: number
  totalCarbohydratesG?: number
}

export function parseLabel(text: string) {
  const input = text.normalize('NFKC').replace(/\r\n?/g, '\n')
  const ingredientMatch = ingredientBlock.exec(input)
  const ingredientsText = ingredientMatch?.[1].replace(/\s+/g, ' ').trim() || undefined
  const nutritionText = input.replace(ingredientBlock, '\n')
  const servingPattern = /\bserving[ \t]+size[ \t]*[:=]?\s*((?:(?![ \t]+(?:amount per serving|calories|% daily value)\b)[^\n])+)/i
  const servingSize = servingPattern.exec(nutritionText)?.[1].replace(/\s+/g, ' ').trim() || undefined
  const metric = servingSize && metricServing.exec(servingSize)
  const servingQuantityG = metric ? quantity(metric[1]) : undefined
  const servingUnit = metric ? metric[2].toLowerCase() === 'ml' ? 'mL' : 'g' : undefined
  const panel = nutritionText.replace(servingPattern, '\n')
  const headings = Array.from(panel.matchAll(basisPattern))
  const explicit100 = headings.find(heading => heading[1])
  const basis = explicit100 ? 'per_100g' : 'per_serving'
  const unit = explicit100?.[1]?.toLowerCase() === 'ml' ? 'mL' : explicit100 ? 'g' : servingUnit
  const per100Column = explicit100 && headings[0] !== explicit100 &&
    !panel.slice(headings[0].index, explicit100.index).match(nutrientLabels) ? 1 : 0
  const extracted: ExtractedNutrition = {}
  let sodiumMg: number | undefined
  let addedSugars: number | undefined

  const matches = Array.from(panel.matchAll(nutrientLabels))
  for (const [index, match] of matches.entries()) {
    const label = match[0].toLowerCase().replace(/\s+/g, ' ')
    const amounts = values(panel.slice(match.index + match[0].length, matches[index + 1]?.index))
    if (label === 'calories' || label === 'energy') {
      const kj = amounts.filter(item => item.unit === 'kj')[per100Column]
      const kcal = amounts.filter(item => item.unit === 'kcal')[per100Column]
      const unmarked = amounts.filter(item => !item.unit)[per100Column]
      extracted.energyKj ??= kj?.value ?? (label === 'energy' ? unmarked?.value : undefined)
      extracted.energyKcal ??= kcal?.value ?? (label === 'calories' ? unmarked?.value : undefined)
      continue
    }
    const selected = amounts.filter(item => !item.unit || item.unit === 'g' || item.unit === 'mg')[per100Column]
    if (selected) {
      const grams = selected.value / (selected.unit === 'mg' ? 1000 : 1)
      if (/^(?:total )?sugars?$/.test(label)) extracted.sugarsG ??= grams
      else if (/^added sugars?$/.test(label)) addedSugars ??= grams
      else if (/^(?:saturated fat|saturates?)$/.test(label)) extracted.saturatedFatG ??= grams
      else if (/^(?:total )?fat$/.test(label)) extracted.fatG ??= grams
      else if (/^total carbohydrates?$/.test(label)) extracted.totalCarbohydratesG ??= grams
      else if (/^carbohydrates?$/.test(label)) extracted.carbohydratesG ??= grams
      else if (label === 'salt') extracted.saltG ??= grams
      else if (label === 'sodium') sodiumMg ??= selected.value * (selected.unit === 'g' ? 1000 : 1)
      else if (label.includes('fib')) extracted.fiberG ??= grams
      else if (label === 'protein') extracted.proteinG ??= grams
      else if (label === 'includes' && /^added\s+sugars?$/i.test(matches[index + 1]?.[0] ?? '')) addedSugars ??= grams
    }
  }

  const confidenceNotes: string[] = []
  if (extracted.sugarsG === undefined && addedSugars !== undefined) {
    extracted.sugarsG = addedSugars
    confidenceNotes.push('Only added sugars were found. Verify the total sugars before saving.')
  }
  if (extracted.saltG === undefined && sodiumMg !== undefined) {
    extracted.saltG = rounded(sodiumMg * 2.5 / 1000)
    confidenceNotes.push('Converted sodium to salt using sodium × 2.5 by weight.')
  }
  if (extracted.energyKj === undefined && extracted.energyKcal !== undefined) extracted.energyKj = rounded(extracted.energyKcal * kjPerKcal)
  if (extracted.energyKcal === undefined && extracted.energyKj !== undefined) extracted.energyKcal = rounded(extracted.energyKj / kjPerKcal)

  const rawNutrients: [keyof Nutriments, string, number | undefined][] = [
    ['energyKj', 'Energy', extracted.energyKj], ['sugars', 'Sugars', extracted.sugarsG],
    ['saturatedFat', 'Saturated fat', extracted.saturatedFatG], ['totalFat', 'Total fat', extracted.fatG],
    ['carbohydrates', 'Carbohydrates excluding fiber', extracted.carbohydratesG],
    ['totalCarbohydrates', 'Total carbohydrates', extracted.totalCarbohydratesG],
    ['salt', 'Salt', extracted.saltG], ['fiber', 'Fiber', extracted.fiberG], ['protein', 'Protein', extracted.proteinG],
  ]
  const found = rawNutrients.filter(([, , value]) => value !== undefined)
  const convertedFromServing = basis === 'per_serving' && !!servingQuantityG && found.length > 0
  const nutriments: Nutriments = {}
  if (basis === 'per_100g' || convertedFromServing) {
    const scale = convertedFromServing ? 100 / servingQuantityG! : 1
    for (const [key, , value] of found) nutriments[key] = rounded(value! * scale)
  }
  if (found.length) {
    confidenceNotes.unshift('Read: ' + found.map(([, name]) => name).join(', ') + '.')
    if (convertedFromServing) confidenceNotes.push('Converted per-serving amounts to per 100 ' + unit + ' using ' + servingQuantityG + ' ' + unit + ' per serving.')
    else if (!explicit100) confidenceNotes.push('No usable serving weight or volume. Nutrition amounts were not filled; enter values per 100 g or mL manually.')
    else confidenceNotes.push('Read nutrition amounts per 100 ' + unit + '.')
  }
  const organic = /\b(?:USDA\s+organic|certified\s+organic)\b/i.test(input)
  if (servingSize) confidenceNotes.push('Serving size: ' + servingSize + '.')
  if (ingredientsText) confidenceNotes.push('Read the ingredient list.')
  if (organic) confidenceNotes.push('Found a certified organic label claim. Verify the package.')
  return { ...extracted, basis, unit, servingSize, servingQuantityG, servingUnit, convertedFromServing, nutriments, ingredientsText, organic, confidenceNotes }
}
