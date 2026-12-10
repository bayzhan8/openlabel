import { expect, it } from 'vitest'
import { ingredientWatch } from './ingredientWatch'

it('shows matched phrases as labelled, keeps direct and source-dependent results distinct, and deduplicates evidence', () => {
  const result = ingredientWatch({
    ingredientsText: 'Pork fat, Bacon, ham, prosciutto, pancetta, porcine gelatin, carmine, Cochineal extract, wine, Mirin, wine, pepperoni',
    additivesTags: ['en:e120', 'en:e120'],
  })
  expect(result.flags).toMatchObject([
    { category: 'direct', phrases: ['Pork fat', 'Bacon', 'ham', 'prosciutto', 'pancetta', 'porcine gelatin'] },
    { category: 'direct', phrases: ['pepperoni'] },
    { category: 'direct', phrases: ['carmine', 'Cochineal extract'], tags: ['en:e120'] },
    { category: 'direct', phrases: ['wine', 'Mirin'] },
    { category: 'source_dependent', phrases: ['porcine gelatin'] },
  ])
  expect(result.ingredientTextMissing).toBe(false)
})

it.each([
  ['E120', 'Carmine (E120)'], ['E441', 'Gelatin (E441)'], ['E471', 'Mono- and diglycerides (E471)'],
  ['E422', 'Glycerin (E422)'], ['E920', 'L-cysteine (E920)'], ['E904', 'Shellac (E904)'],
])('reports %s from both structured tags and raw text', (code, label) => {
  expect(ingredientWatch({ ingredientsText: code, additivesTags: [`en:${code.toLowerCase()}`] }).flags)
    .toMatchObject([{ label, phrases: [code], tags: [`en:${code.toLowerCase()}`] }])
})

it('describes additional variable sources and common aliases', () => {
  const { flags } = ingredientWatch({
    ingredientsText: "fish gelatine, Mono- and diglycerides of fatty acids, glycerol, L-cysteine, animal rennet, animal enzymes, lipase, pepsin, confectioner's glaze, vanilla extract, beef tallow, suet, bone char, collagen, keratin",
    ingredientsAnalysisTags: ['en:alcohol'],
  })
  expect(flags.map(flag => flag.label)).toEqual([
    'Alcohol', 'Gelatin (E441)', 'Mono- and diglycerides (E471)', 'Glycerin (E422)', 'L-cysteine (E920)',
    'Rennet and enzymes', 'Shellac (E904)', 'Vanilla extract', 'Tallow / Suet', 'Bone char / Collagen / Keratin',
  ])
  expect(flags[1].phrases).toEqual(['fish gelatine'])
  expect(flags[2].phrases).toEqual(['Mono- and diglycerides of fatty acids'])
})

it('matches standalone drink names and named alcohol', () => {
  const phrases = ['Alcohol', 'ethanol', 'beer', 'ale', 'rum', 'brandy', 'vodka', 'bourbon', 'whiskey', 'whisky', 'liqueur', 'sake']
  expect(ingredientWatch({ ingredientsText: phrases.join(', '), labelsTags: ['en:carmine'] }).flags)
    .toMatchObject([{ label: 'Carmine (E120)', tags: ['en:carmine'] }, { label: 'Alcohol', phrases }])
})

it('avoids substrings and named non-target or alcohol-free ingredients without hiding independent matches', () => {
  const traps = 'cream of tartar, cocoa butter, ginger ale, root beer, ginger beer, buttermilk, peanut butter, sugar alcohols, cetyl alcohol, non-alcoholic beer, alcohol-free wine, alcohol-free vanilla extract, vanilla extract (alcohol-free), graham, sorghum, turkey bacon, chicken ham, E1200'
  expect(ingredientWatch({ ingredientsText: traps }).flags).toEqual([])
  expect(ingredientWatch({ ingredientsText: traps + ', rum, pork' }).flags.map(flag => flag.phrases)).toEqual([['pork'], ['rum']])
})

it('identifies missing text and only reports affirmative upstream labels', () => {
  const result = ingredientWatch({
    ingredientsText: '   ',
    labelsTags: ['en:halal', 'en:kosher', 'en:vegan', 'en:non-vegetarian', 'en:not-halal'],
    ingredientsAnalysisTags: ['en:vegan', 'en:vegetarian', 'en:gelatine', 'en:non-vegan'],
  })
  expect(result.certifications).toEqual(['Halal-labeled', 'Kosher-labeled', 'Vegan', 'Vegetarian'])
  expect(result.ingredientTextMissing).toBe(true)
  expect(result.flags).toMatchObject([{ label: 'Gelatin (E441)', phrases: [], tags: ['en:gelatine'] }])
  expect(ingredientWatch({}).ingredientTextMissing).toBe(true)
})
