import type { NormalizedProduct } from '../../types/product'

type Category = 'direct' | 'source_dependent'
type Rule = readonly [label: string, category: Category, pattern: string, note: string]
const rules: readonly Rule[] = [
  ['Pork / Lard', 'direct', 'pork(?: fat| gelat(?:in|ine))?|porcine(?: fat| gelat(?:in|ine))?|lard|bacon|ham|prosciutto|pancetta',
    'The ingredient names pork or a preparation commonly made from pork. Check the package for any source details.'],
  ['Pepperoni', 'direct', 'pepperoni', 'Pepperoni can contain pork, other meats, or be plant-based. Check the label for the ingredients used.'],
  ['Carmine (E120)', 'direct', 'carmines?|cochineal(?: extract)?|carminic acid|e[ -]?120',
    'Carmine is a colorant derived from cochineal insects.'],
  ['Alcohol', 'direct', 'alcohol|ethanol|wine|beer|ale|rum|brandy|vodka|bourbon|whisk(?:ey|y)|liqueurs?|mirin|sake',
    'The list names alcohol or an alcoholic ingredient. It does not say how much remains in the finished food.'],
  ['Gelatin (E441)', 'source_dependent', '(?:(?:bovine|beef|fish|porcine|pork) )?gelat(?:in|ine)|e[ -]?441',
    'Gelatin can come from pigs, cattle or fish. The source is not known unless it is named.'],
  ['Mono- and diglycerides (E471)', 'source_dependent', 'mono[ -]*(?:and|&)\x20*di[ -]?glycerides?(?: of fatty acids)?|monoglycerides?|diglycerides?|e[ -]?471',
    'These emulsifiers can be made from plant oils or animal fats.'],
  ['Glycerin (E422)', 'source_dependent', 'glycer(?:in(?:e)?|ol)|e[ -]?422',
    'Glycerin can be made from plant or animal fats, or produced synthetically.'],
  ['L-cysteine (E920)', 'source_dependent', 'l[ -]cysteine|e[ -]?920',
    'L-cysteine can be made from animal materials such as poultry feathers, or produced by fermentation or synthesis.'],
  ['Rennet and enzymes', 'source_dependent', '(?:(?:animal|microbial|vegetarian|vegetable|plant) )?rennet|animal enzymes?|pepsin|lipase',
    'Rennet and lipase can come from animals or microbes; some rennet is plant-derived. Pepsin and enzymes explicitly labelled animal indicate an animal source.'],
  ['Shellac (E904)', 'source_dependent', "shellac|confectioner['’]?s glaze|e[ -]?904",
    'Shellac is a resin made by lac insects. A glaze label may not name the resin it uses.'],
  ['Vanilla extract', 'source_dependent', 'vanilla extract',
    'Vanilla extract often uses alcohol as a solvent. An alcohol-free product may use another solvent.'],
  ['Tallow / Suet', 'source_dependent', 'tallow|suet', 'Tallow and suet are animal fats. Check the ingredient list for the species.'],
  ['Bone char / Collagen / Keratin', 'source_dependent', 'bone char|collagen|keratin',
    'Bone char is made from animal bones. Collagen and keratin can come from animal tissue; the listed name may not identify the source.'],
]

const exclusions = /\bvanilla extract\s*\(alcohol[ -]free\)|\b(?:sugar alcohols?|(?:cetyl|stearyl|cetearyl|behenyl|benzyl|isopropyl|fatty|polyvinyl) alcohol|root beers?|ginger (?:beers?|ales?)|wine vinegars?|(?:turkey|chicken|beef|vegetarian|vegan|plant[- ]based) (?:ham|bacon)|alcohol[ -]free vanilla extract|(?:non[- ]alcoholic|alcohol[- ]free)(?:\s+(?:wine|beer|ale|rum|brandy|vodka|bourbon|whisk(?:ey|y)|liqueur|mirin|sake))?)\b/gi

const labelNames: Record<string, string> = {
  halal: 'Halal-labeled', kosher: 'Kosher-labeled', vegan: 'Vegan', vegetarian: 'Vegetarian',
}
const tagName = (tag: string) => tag.trim().toLowerCase().replace(/^[a-z]{2}:/, '')
const compiled = rules.map(([label, category, pattern, note]) => ({
  label, category, note, textPattern: new RegExp(`\\b(?:${pattern})\\b`, 'gi'),
  tagPattern: new RegExp(`^(?:${pattern})$`, 'i'),
}))

export function ingredientWatch(product: Pick<NormalizedProduct, 'ingredientsText' | 'additivesTags' | 'ingredientsAnalysisTags' | 'labelsTags'>) {
  const original = product.ingredientsText?.trim() ?? ''
  const input = original.replace(exclusions, ignored => ' '.repeat(ignored.length))
  const tags = [...product.additivesTags ?? [], ...product.ingredientsAnalysisTags ?? [], ...product.labelsTags ?? []]
  const flags = compiled.flatMap(({ label, category, note, textPattern, tagPattern }) => {
    const phrases = [...new Set([...input.matchAll(textPattern)].map(match => original.slice(match.index, match.index + match[0].length)))]
    const matchedTags = [...new Set(tags.filter(tag => tagPattern.test(tagName(tag).replaceAll('-', ' '))))]
    return phrases.length || matchedTags.length ? [{ label, category, note, phrases, tags: matchedTags }] : []
  })
  const certifications = [...new Set([...product.labelsTags ?? [], ...product.ingredientsAnalysisTags ?? []]
    .flatMap(tag => {
      const name = tagName(tag)
      return Object.hasOwn(labelNames, name) ? [labelNames[name]] : []
    }))]
  return { flags, certifications, ingredientTextMissing: !original }
}
